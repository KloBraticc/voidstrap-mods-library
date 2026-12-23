import type { Atom, Engine } from 'voidstrap';

type SettingKey = 'customNavigation' | `hideTopBarItem_${string}`;
const atoms = new Map<SettingKey, Atom<boolean>>();
const prefix = 'ui-tweaks.settings.';

export function initialNavigation(value: unknown, legacyMode: unknown): boolean {
  if (typeof value === 'boolean') return value;
  return legacyMode !== 'dropdown';
}

export function migrateSettings($: Engine): void {
  const key = prefix + 'customNavigation';
  const current = $.store.get(key);
  if (typeof current !== 'boolean') {
    $.store.set(key, initialNavigation(current, $.store.get(prefix + 'topbarMode')));
  }
}

function settingAtom($: Engine, key: SettingKey): Atom<boolean> {
  let value = atoms.get(key);
  if (!value) {
    const stored = $.store.get(prefix + key);
    value = atom(prefix + key, typeof stored === 'boolean' ? stored : key === 'customNavigation');
    atoms.set(key, value);
  }
  return value;
}

export function getSetting($: Engine, key: SettingKey): boolean {
  return read($, settingAtom($, key));
}

export function setSetting($: Engine, key: SettingKey, value: boolean): void {
  const current = settingAtom($, key);
  if (read($, current) === value) return;
  update($, current, () => value);
  $.store.set(prefix + key, value);
}

export function visibilityKey(id: string): `hideTopBarItem_${string}` {
  return `hideTopBarItem_${id}`;
}
