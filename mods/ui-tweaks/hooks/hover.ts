import type { CursorPosition, Engine, UiNode } from 'voidstrap';
import type { NavItem } from './constants';

const marker = 'ui-tweaks-nav:';
// Short debounce so brushing past a button doesn't flash its label.
// Only applies when coming from nowhere; moving between buttons is instant.
export const hoverDelay = 30;
// Timer-driven frames. Width, label reveal and opacity all advance together.
export const frameDelay = 16;
// Label develop-out / fade-out duration. Smooth, not slow.
export const openDuration = 140;
export const closeDuration = 120;
// Legacy threshold for expanded(). It no longer controls button width: the
// button is always exactly as wide as its label needs at the current progress.
export const revealThreshold = 0.05;

const collapsedWidth = 32;
const labelGap = 9;

function clamp01(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 3);
}

/**
 * Button width for the current animation progress. Both endpoints are the same
 * as before (32 when closed, 32 + labelWidth + 9 when fully open), but every
 * value in between is now a real width instead of a binary snap. This is what
 * makes the pill grow in lockstep with its label, like Voidstrap's native
 * Extensions / Mod Packs pills.
 */
export function buttonWidth(item: Pick<NavItem, 'labelWidth'>, progress: number | boolean): number {
  const amount = typeof progress === 'boolean' ? (progress ? 1 : 0) : clamp01(progress);
  return collapsedWidth + (item.labelWidth + labelGap) * amount;
}

/** Visible width of the label. The Text node itself clips the text as it grows. */
export function labelWidth(item: Pick<NavItem, 'labelWidth'>, progress: number): number {
  return (item.labelWidth + 8) * clamp01(progress);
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

/**
 * The only layout information we need: where the row starts and how it is
 * scaled. Button positions and widths are derived from the same progress values
 * that draw the pill, so hit testing follows the animated layout for free.
 */
interface Geometry {
  x: number;
  y: number;
  height: number;
  scale: number;
}

export function createHover($: Engine, visibleItems: () => readonly NavItem[]) {
  const values = new Map<string, number>();
  const transitions = new Map<string, Transition>();
  let geometry: Geometry | undefined;
  let pending: number | undefined;
  let pendingId: string | undefined;
  let animation: number | undefined;
  let generation = 0;
  let target: string | undefined;
  let active = false;
  let windowWidth = 0;
  let windowHeight = 0;
  let inTopbar = false;
  let pausedAt: number | undefined;

  function progressOf(id: string): number {
    return clamp01(values.get(id) ?? 0);
  }

  /**
   * Resolve the row's anchor once. The first custom button always sits at the
   * row's left edge, so its measured position does not depend on which labels
   * are open at the moment of measurement. Everything after it is predicted
   * from progress instead of queried again. $.ui.query() is only used here.
   */
  function measure(): Geometry | undefined {
    const items = visibleItems();
    if (items.length === 0) {
      geometry = undefined;
      return undefined;
    }
    const ids = new Set(items.map(item => item.id));
    const markers = $.ui.query({ textContains: marker, ancestor: 'TopNavIconsContent' })
      .filter(node => node.visible && node.text?.startsWith(marker) && ids.has(node.text.slice(marker.length)));
    const buttons = $.ui.query({ type: 'Button', ancestor: 'TopNavIconsContent', all: true });
    const found = buttonBounds(markers, buttons);
    const byId = new Map(found.map(node => [node.text!.slice(marker.length), node]));
    const first = byId.get(items[0].id);
    if (byId.size !== items.length || !first || first.x === undefined || first.y === undefined) {
      geometry = undefined;
      return undefined;
    }
    const height = first.height ?? 32;
    geometry = {
      x: first.x,
      y: first.y,
      height,
      scale: height > 0 ? height / 32 : 1,
    };
    return geometry;
  }

  function predictedBounds(items: readonly NavItem[], model: Geometry): UiNode[] {
    const bounds: UiNode[] = [];
    let x = model.x;
    for (const item of items) {
      const width = buttonWidth(item, progressOf(item.id)) * model.scale;
      bounds.push({
        type: 'Button',
        visible: true,
        panel: false,
        x,
        y: model.y,
        width,
        height: model.height,
        text: navMarker(item.id),
      });
      x += width;
    }
    return bounds;
  }

  /** Hit test against where buttons are now, not where they were at rest. */
  function hit(position: Pick<CursorPosition, 'x' | 'y' | 'insideWindow'>): string | undefined {
    if (!position.insideWindow) return undefined;
    const model = geometry ?? measure();
    if (!model) return undefined;
    return hitNav(position, predictedBounds(visibleItems(), model));
  }

  function scheduleTick(): void {
    if (animation !== undefined || transitions.size === 0) return;
    const ticket = generation;
    const timer = $.clock.after(frameDelay, () => {
      if (ticket !== generation || animation !== timer) return;
      animation = undefined;
      if (!active) return;
      tick();
    });
    animation = timer;
  }

  function tick(): void {
    if (transitions.size === 0) return;
    const now = $.clock.now();
    // Repainting the widget replaces its WPF buttons, which would swallow a
    // click that is still held down. Freeze the tween, then resume exactly
    // where it stopped when the button is released (no jump to the end).
    if ($.cursor.get().isDown) {
      if (pausedAt === undefined) pausedAt = now;
      scheduleTick();
      return;
    }
    if (pausedAt !== undefined) {
      const pausedFor = Math.max(0, now - pausedAt);
      for (const transition of transitions.values()) transition.started += pausedFor;
      pausedAt = undefined;
    }
    for (const [id, transition] of Array.from(transitions)) {
      const t = clamp01((now - transition.started) / transition.duration);
      if (t >= 1) {
        if (transition.to === 0) values.delete(id);
        else values.set(id, 1);
        transitions.delete(id);
      } else {
        const eased = easeOutCubic(t);
        values.set(id, transition.from + (transition.to - transition.from) * eased);
      }
    }
    $.ui.refresh();
    scheduleTick();
  }

  function expanded(id: string): boolean {
    return progressOf(id) > revealThreshold;
  }

  /** True while a pill is fully open or already on its way to being open. */
  function committedOpen(id: string, current: number): boolean {
    if (current >= 1) return true;
    if (current <= 0) return false;
    const transition = transitions.get(id);
    return transition === undefined || transition.to === 1;
  }

  function animateTo(next: string | undefined): void {
    const items = visibleItems();
    const wanted = new Set(items.map(item => item.id));
    const nextIndex = next === undefined ? -1 : items.findIndex(item => item.id === next);
    const now = $.clock.now();
    let changed = false;

    for (const [index, item] of items.entries()) {
      const id = item.id;
      const current = values.get(id) ?? 0;
      const existing = transitions.get(id);
      const isTarget = index === nextIndex;
      // Pills already open to the left of the pointer stay open, like the
      // native title pills. A pill that is still opening counts as open; one
      // that has begun closing stays closing until it is hovered directly.
      const staysOpen = !isTarget && nextIndex >= 0 && index < nextIndex && committedOpen(id, current);
      if (isTarget || staysOpen) {
        if (current >= 1) {
          if (existing) transitions.delete(id);
        } else if (!existing || existing.to !== 1) {
          // Start (or reverse) from the value currently on screen. No 0.12
          // head-start, no threshold snap: the first frame is genuinely tiny.
          transitions.set(id, { from: current, to: 1, started: now, duration: openDuration });
        }
      } else if (current <= 0) {
        if (existing) transitions.delete(id);
      } else if (!existing || existing.to !== 0) {
        transitions.set(id, { from: current, to: 0, started: now, duration: closeDuration });
      }
    }

    // Items that disappeared (hidden in settings, platform change, ...) must
    // not keep animation state alive or resurrect a stale width later.
    for (const id of Array.from(transitions.keys())) {
      if (!wanted.has(id)) transitions.delete(id);
    }
    for (const id of Array.from(values.keys())) {
      if (!wanted.has(id)) {
        values.delete(id);
        changed = true;
      }
    }

    if (changed) $.ui.refresh();
    scheduleTick();
  }

  function setTarget(next: string | undefined): void {
    // A pending dwell belongs to the position it was requested for. Moving
    // anywhere else restarts it, so a fast brush through the bar never flashes
    // the intermediate button's label.
    if (pending !== undefined) {
      if (next === pendingId) return;
      $.clock.cancel(pending);
      pending = undefined;
      pendingId = undefined;
    } else if (next === target) {
      return;
    }

    if (next === undefined) {
      if (target !== undefined) {
        target = undefined;
        animateTo(undefined);
      }
      return;
    }

    if (target === undefined) {
      const ticket = generation;
      pendingId = next;
      pending = $.clock.after(hoverDelay, () => {
        if (!active || ticket !== generation) return;
        pending = undefined;
        pendingId = undefined;
        // Re-hit at commit time: other pills may have finished closing (or
        // opened) while we waited, shifting the row under a stationary cursor.
        const actual = hit($.cursor.get());
        if (actual === undefined) return;
        target = actual;
        animateTo(actual);
      });
      return;
    }

    // Nothing is pending and a pill is already being tracked: switch at once.
    target = next;
    animateTo(next);
  }

  function stop(): void {
    active = false;
    generation++;
    for (const timer of [pending, animation]) {
      if (timer !== undefined) $.clock.cancel(timer);
    }
    pending = animation = undefined;
    pendingId = undefined;
    target = undefined;
    geometry = undefined;
    windowWidth = 0;
    windowHeight = 0;
    inTopbar = false;
    pausedAt = undefined;
    values.clear();
    transitions.clear();
  }

  return {
    start(enabled: boolean) { stop(); active = enabled; },
    stop,
    invalidate() {
      geometry = undefined;
      if (active) setTarget(undefined);
    },
    expanded,
    progress(id: string) { return progressOf(id); },
    move(position: CursorPosition) {
      if (!active) return;
      if (position.windowWidth !== windowWidth || position.windowHeight !== windowHeight) {
        windowWidth = position.windowWidth;
        windowHeight = position.windowHeight;
        geometry = undefined;
      }
      const insideTopbar = position.insideWindow && position.y >= 0 && position.y <= 96;
      if (!insideTopbar) {
        if (inTopbar) setTarget(undefined);
        inTopbar = false;
        return;
      }
      // Re-anchor after re-entering the top bar, on resize, and after invalidate().
      if (!inTopbar) geometry = undefined;
      inTopbar = true;
      setTarget(hit(position));
    },
    leave() {
      if (!active) return;
      inTopbar = false;
      setTarget(undefined);
    },
  };
}
