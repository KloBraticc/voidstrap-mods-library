import type { Engine } from 'voidstrap';
import { getNavItems, type NavItem } from '../constants';
import { buttonWidth, createHover, labelWidth, navMarker } from '../hover';
import { getSetting, visibilityKey } from '../settings';

const widgetId = 'ui-tweaks-topbar-nav-buttons';
let items: NavItem[] = [];

export function currentItems(): readonly NavItem[] {
  return items;
}

export function createTopbar($: Engine) {
  let attached = false;
  const hiddenNative = new Set<string>();

  function customItems(): NavItem[] {
    return items.filter(item => (item.page || item.id === 'extensions') && !getSetting($, visibilityKey(item.id)));
  }

  const hover = createHover($, customItems);

  function clear(): void {
    hover.stop();
    if (attached) $.ui.detach(widgetId);
    attached = false;
    $.ui.undo('ui-tweaks-hide-native-pages');
    for (const id of hiddenNative) {
      $.ui.undo('ui-tweaks-hide-native-' + id);
    }
    hiddenNative.clear();
    // Remove rules from earlier releases when reloading the mod.
    for (const id of [
      'ui-tweaks-topbar-margin',
      'ui-tweaks-hide-pages-button',
      'ui-tweaks-hide-extensions-button',
      'ui-tweaks-hide-classic-section',
      'ui-tweaks-hide-classic-items',
    ]) $.ui.undo(id);
  }

  function apply(): void {
    items = getNavItems($);
    hover.start(getSetting($, 'customNavigation'));
    $.ui.rule({
      id: 'ui-tweaks-hide-native-pages',
      target: { name: 'PagesMenuButton' },
      set: { hidden: true },
    });
    for (const item of items) {
      if (!item.nativeTarget) continue;
      // Extensions uses the mod's icon. The Linux runtime keeps its native button.
      const hide = item.id === 'extensions' || getSetting($, visibilityKey(item.id));
      if (hide && !hiddenNative.has(item.id)) {
        $.ui.rule({
          id: 'ui-tweaks-hide-native-' + item.id,
          target: { name: item.nativeTarget },
          set: { hidden: true },
        });
        hiddenNative.add(item.id);
      } else if (!hide && hiddenNative.has(item.id)) {
        $.ui.undo('ui-tweaks-hide-native-' + item.id);
        hiddenNative.delete(item.id);
      }
    }
    if (!attached) {
      $.ui.attach({ id: widgetId, anchor: 'ModPagesMenuButton', placement: 'after' });
      attached = true;
    }
  }

  function navigate(item: NavItem): void {
    if (item.page) {
      $.nav.open(item.page);
    } else if (item.nativeTarget) {
      const result = $.ui.press({ name: item.nativeTarget });
      if (!result.ok) {
        $.log(`ui-tweaks: failed to press native button "${item.nativeTarget}"`);
        if ($.app.platform === 'windows') $.nav.open('Extensions');
      }
    }
  }

  function render() {
    const { Stack, Box, Canvas, Button, Image, Text } = $.ui.resolve();
    return (
      <Stack direction="row" gap={0} height={32}>
        {customItems().length > 0 && (
          <Box width={1} height={18} margin="7,0,7,0" verticalAlignment="center" background="DividerStrokeColorDefaultBrush" />
        )}
        {customItems().map(item => {
          const progress = hover.progress(item.id);
          // One progress value drives the pill, the clipped label and its fade.
          // Nothing here is binary any more: the button grows with its label.
          const width = buttonWidth(item, progress);
          return (
            <Canvas key={item.id} width={width} height={32}>
              <Button
                key={item.id + '-press'}
                tooltip={getSetting($, 'customNavigation') && progress === 0 ? item.label : undefined}
                width={width}
                height={32}
                minWidth={0}
                padding={0}
                variant="transparent"
                onPress={() => navigate(item)}
              />
              {item.asset && <Image
                key={item.id + '-icon'}
                src={item.asset}
                width={16}
                height={16}
                opacity={0.604}
                margin={0}
                left={8}
                top={8}
                hitTestVisible={false}
              />}
              {progress > 0 && (
                <Text
                  key={item.id + '-label'}
                  text={item.label}
                  size={13}
                  bold={true}
                  wrap={false}
                  color="TextFillColorPrimaryBrush"
                  opacity={progress}
                  width={labelWidth(item, progress)}
                  height={19}
                  left={31}
                  top={6}
                  margin={0}
                  hitTestVisible={false}
                />
              )}
              <Text
                key={item.id + '-bounds'}
                text={navMarker(item.id)}
                size={8}
                color="#00000000"
                width={width}
                height={32}
                left={0}
                top={0}
                margin={0}
                hitTestVisible={false}
              />
            </Canvas>
          );
        })}
      </Stack>
    );
  }

  return { apply, clear, render, hover };
}

export { widgetId };
