import type { CursorPosition, Engine, UiNode } from 'voidstrap';
import type { NavItem } from './constants';

const marker = 'ui-tweaks-nav:';
// How long the pointer must rest on a button before its label reveals.
// Kept short so it feels prompt, long enough that a quick flick doesn't flash labels.
const hoverDelay = 30;
// One animation tick ~60 fps (was 40 ms / 25 fps, which is what made it look wanky).
const frameDelay = 16;
// Total time a label takes to fully open / close. Same overall speed as before,
// just a smooth curve instead of a few hard jumps.
const openDuration = 140;
const closeDuration = 120;
// A label counts as "revealed" once its progress passes this. Below it the button
// snaps back to its narrow width so spacing stays correct.
const revealThreshold = 0.05;

export function buttonWidth(item: NavItem, expanded: boolean): number {
  return expanded ? 32 + item.labelWidth + 9 : 32;
}

export function labelWidth(item: NavItem, progress: number): number {
  return Math.max(1, (item.labelWidth + 8) * Math.max(0, Math.min(1, progress)));
}

export function navMarker(id: string): string {
  return marker + id;
}

export function hitNav(
  position: Pick<CursorPosition, 'x' | 'y' | 'insideWindow'>,
  bounds: readonly UiNode[],
): string | undefined {
  if (!position.insideWindow) return undefined;
  return bounds.find(node =>
    node.visible && node.text?.startsWith(marker) &&
    node.x !== undefined && node.y !== undefined &&
    node.width !== undefined && node.height !== undefined &&
    position.x >= node.x && position.x < node.x + node.width &&
    position.y >= node.y && position.y < node.y + node.height
  )?.text?.slice(marker.length);
}

export function buttonBounds(markers: readonly UiNode[], buttons: readonly UiNode[]): UiNode[] {
  return markers.flatMap(markerNode => {
    const button = buttons.find(node =>
      node.visible && !node.name && node.x !== undefined && node.y !== undefined &&
      node.width !== undefined && node.height !== undefined && node.height > 0 &&
      markerNode.x !== undefined && markerNode.y !== undefined &&
      Math.abs(node.x - markerNode.x) <= 1 && Math.abs(node.y - markerNode.y) <= 1 &&
      Math.abs(node.width - (markerNode.width ?? 0)) <= 1
    );
    return button ? [{ ...button, text: markerNode.text }] : [];
  });
}

interface Transition {
  from: number;
  to: 0 | 1;
  started: number;
  duration: number;
}

// Cubic ease-out: starts slow, accelerates, ends slow. Smooth on both open and close.
function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function createHover($: Engine, visibleItems: () => readonly NavItem[]) {
  const values = new Map<string, number>();
  const transitions = new Map<string, Transition>();
  let bounds: UiNode[] | undefined;
  let pending: number | undefined;
  let animation: number | undefined;
  let measurement: number | undefined;
  let target: string | undefined;
  let active = false;
  let windowWidth = 0;
  let inTopbar = false;

  function measure(): UiNode[] {
    const ids = new Set(visibleItems().map(item => item.id));
    const markers = $.ui.query({ textContains: marker, ancestor: 'TopNavIconsContent' })
      .filter(node => node.visible && node.text?.startsWith(marker) && ids.has(node.text.slice(marker.length)));
    const buttons = $.ui.query({ type: 'Button', ancestor: 'TopNavIconsContent', all: true });
    const found = buttonBounds(markers, buttons);
    if (found.length) bounds = found;
    return found;
  }

  function hit(position: CursorPosition): string | undefined {
    return hitNav(position, bounds ?? measure());
  }

  function layoutChanged(): void {
    bounds = undefined;
    if (measurement !== undefined) $.clock.cancel(measurement);
    // The widget is rendered asynchronously. Measure the new layout once it has settled.
    measurement = $.clock.after(100, () => {
      measurement = undefined;
      if (!active) return;
      measure();
      const position = $.cursor.get();
      if (position.insideWindow && position.y <= 96) setTarget(hit(position));
    });
  }

  function tick(): void {
    if (animation !== undefined || transitions.size === 0) return;
    const started = $.clock.now();
    animation = $.clock.after(frameDelay, () => {
      animation = undefined;
      if ($.cursor.get().isDown) {
        tick();
        return;
      }
      const now = $.clock.now();
      let changed = false;
      let resized = false;
      for (const [id, transition] of transitions) {
        // Never continue opening a label after the pointer has moved elsewhere.
        if (transition.to === 1 && target !== id) {
          transitions.delete(id);
          continue;
        }
        const t = Math.min(1, (now - transition.started) / transition.duration);
        const eased = easeOut(t);
        const value = transition.from + (transition.to - transition.from) * eased;
        if (t >= 1) {
          values.set(id, transition.to);
          transitions.delete(id);
          resized = changed = true;
        } else {
          values.set(id, value);
          changed = true;
        }
      }
      if (changed) $.ui.refresh();
      if (resized) layoutChanged();
      tick();
    });
  }

  function isExpanded(id: string): boolean {
    return (values.get(id) ?? 0) > revealThreshold;
  }

  function animateTo(next: string | undefined): void {
    const items = visibleItems();
    const nextIndex = items.findIndex(item => item.id === next);
    let changed = false;
    let resized = false;
    const started = $.clock.now();
    for (const [index, item] of items.entries()) {
      const id = item.id;
      const keep = nextIndex >= 0 && (index === nextIndex || (index < nextIndex && isExpanded(id)));
      const current = values.get(id) ?? 0;
      const existing = transitions.get(id);
      if (keep && index < nextIndex) {
        // Already open to the left: make sure it's fully open and no longer animating.
        if (current !== 1) { values.set(id, 1); changed = true; }
        if (existing) { transitions.delete(id); resized = true; }
      } else if (keep && current === 0) {
        values.set(id, 0.12);
        transitions.set(id, { from: 0.12, to: 1, started, duration: openDuration });
        changed = resized = true;
      } else if (keep && current > 0 && current < 1 && (!existing || existing.to !== 1)) {
        transitions.set(id, { from: current, to: 1, started, duration: openDuration });
        changed = true;
      } else if (!keep && current > 0 && (!existing || existing.to !== 0)) {
        transitions.set(id, { from: current, to: 0, started, duration: closeDuration });
        changed = true;
      }
    }
    if (changed) $.ui.refresh();
    if (resized) layoutChanged();
    tick();
  }

  function setTarget(next: string | undefined): void {
    if (target === next) return;
    target = next;
    if (pending !== undefined) $.clock.cancel(pending);
    pending = undefined;
    if (!next) {
      animateTo(undefined);
      return;
    }
    pending = $.clock.after(hoverDelay, () => {
      pending = undefined;
      if (!active) return;
      // Recheck the live pointer and actual rendered bounds before opening.
      const actual = hitNav($.cursor.get(), measure());
      if (actual !== target) setTarget(actual);
      else animateTo(actual);
    });
  }

  function stop(): void {
    active = false;
    for (const timer of [pending, animation, measurement]) {
      if (timer !== undefined) $.clock.cancel(timer);
    }
    pending = animation = measurement = undefined;
    target = undefined;
    bounds = undefined;
    windowWidth = 0;
    inTopbar = false;
    values.clear();
    transitions.clear();
  }

  return {
    start(enabled: boolean) { stop(); active = enabled; },
    stop,
    invalidate() {
      bounds = undefined;
      if (active) setTarget(undefined);
    },
    expanded(id: string) { return isExpanded(id); },
    progress(id: string) { return values.get(id) ?? 0; },
    move(position: CursorPosition) {
      if (!active) return;
      if (position.windowWidth !== windowWidth) {
        windowWidth = position.windowWidth;
        bounds = undefined;
      }
      const insideTopbar = position.insideWindow && position.y >= 0 && position.y <= 96;
      if (!insideTopbar) {
        if (inTopbar) { bounds = undefined; setTarget(undefined); }
        inTopbar = false;
        return;
      }
      if (!inTopbar) bounds = undefined;
      inTopbar = true;
      if (measurement !== undefined) return;
      setTarget(hit(position));
    },
    leave() {
      if (!active) return;
      inTopbar = false;
      bounds = undefined;
      setTarget(undefined);
    },
  };
}
