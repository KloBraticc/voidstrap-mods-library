import type { Register } from 'voidstrap';
import { createTopbar, widgetId } from './renders/topbar';
import { renderSettingsPage } from './renders/settings';
import { migrateSettings } from './settings';

export const register: Register = on => {
  let topbar: ReturnType<typeof createTopbar> | undefined;

  on('session.start', ($, event, next) => {
    migrateSettings($);
    topbar = createTopbar($);
    $.modpages.add({ id: 'ui-change-settings', title: 'UI Tweaks', icon: 'Settings24' });
    topbar.apply();
    return next(event);
  });

  on('session.end', ($, event, next) => {
    topbar?.clear();
    $.modpages.remove('ui-change-settings');
    topbar = undefined;
    return next(event);
  });

  on('cursor.move', (_, position) => { topbar?.hover.move(position); });
  on('cursor.leave', () => { topbar?.hover.leave(); });
  on('page.navigate', (_, event, next) => {
    topbar?.hover.invalidate();
    return next(event);
  });

  on('ui.render', { component: 'Widget', requestId: widgetId }, () => topbar?.render() ?? null);
  on('ui.render', { component: 'Page', requestId: 'ui-change-settings' }, $ =>
    renderSettingsPage($, () => topbar?.apply())
  );
};
