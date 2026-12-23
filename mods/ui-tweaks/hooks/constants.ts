import type { Engine } from 'voidstrap';

export type Platform = Engine['app']['platform'];

export interface NavItem {
  id: string;
  label: string;
  asset?: string;
  labelWidth: number;
  page?: string;
  nativeTarget?: string;
  platforms?: readonly Platform[];
}

const items: readonly NavItem[] = [
  { id: 'home', label: 'Home', asset: 'assets/home-icon.png', labelWidth: 35, page: 'HomePage' },
  { id: 'library', label: 'Library', asset: 'assets/library-icon.png', labelWidth: 40, page: 'LibraryPage' },
  { id: 'servers', label: 'Private Servers', asset: 'assets/private-servers-icon.png', labelWidth: 88, page: 'PrivateServersPage' },
  { id: 'mods', label: 'Voidstrap Mods', asset: 'assets/voidstrap-mods-icon.png', labelWidth: 93, page: 'VoidstrapModsPage' },
  { id: 'manager', label: 'Manager', asset: 'assets/manager-icon.png', labelWidth: 50, page: 'DownloadsPage', platforms: ['windows'] },
  { id: 'extensions', label: 'Extensions', asset: 'assets/extensions-icon.png', labelWidth: 60, nativeTarget: 'ExtensionsTitleButton', platforms: ['windows', 'linux'] },
  { id: 'runtime', label: 'Linux runtime', labelWidth: 80, nativeTarget: 'LinuxRuntimeTitleButton', platforms: ['linux'] },
];

export function availableItems(platform: Platform, hasLinuxRuntime: boolean): NavItem[] {
  return items.filter(item =>
    (!item.platforms || item.platforms.includes(platform)) &&
    (item.id !== 'runtime' || hasLinuxRuntime)
  );
}

export function getNavItems($: Engine): NavItem[] {
  const platform = $.app.platform;
  const hasLinuxRuntime = platform === 'linux' && $.ui.query({ name: 'LinuxRuntimeTitleButton' }).length > 0;
  return availableItems(platform, hasLinuxRuntime);
}
