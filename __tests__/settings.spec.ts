import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  readSetting,
  type SettingName,
} from '../src/settings';

it.each<[SettingName, unknown, unknown]>([
  ['cacheCleanup', true, true],
  // Would count as true, and clear the cache.
  ['cacheCleanup', 'false', undefined],
  ['cacheCleanup', 0, undefined],
  ['notificationOnScreen', 5, 5],
  // Old versions saved numbers as text.
  ['notificationOnScreen', '5', 5],
  ['notificationOnScreen', '', undefined],
  ['notificationOnScreen', 'five', undefined],
  ['notificationOnScreen', null, undefined],
  ['theme', 'dark', 'dark'],
  ['theme', 'sepia', undefined],
])('%s reads %p as %p', (name, value, expected) => {
  expect(readSetting(name, value)).toBe(expected);
});

it('completes settings, and drops those that are wrong or unknown', () => {
  const values = { activeMode: true, debugMode: 'no', newer: 1 };
  expect(normalizeSettings(values, 'linux')).toEqual({
    ...DEFAULT_SETTINGS,
    activeMode: true,
  });
});

it.each([
  [0, 1],
  [-5, 1],
  [9_999_999, 2_147_483],
  [60, 60],
])('keeps a delay of %p seconds at %p', (delayBeforeClean, expected) => {
  const settings = normalizeSettings({ delayBeforeClean }, 'linux');
  expect(settings.delayBeforeClean).toBe(expected);
});

it.each([
  [0, 10],
  [12, 12],
  [99, 24],
])('keeps a page of size %p readable, at %p', (size, expected) => {
  const sizes = { sizePopup: size, sizeSetting: size };
  const settings = normalizeSettings(sizes, 'linux');
  expect(settings.sizePopup).toBe(expected);
  expect(settings.sizeSetting).toBe(expected);
});

it.each([
  ['Firefox', false, 'linux', []],
  ['Chrome', true, 'linux', ['contextualIdentities']],
  [
    'Firefox for Android',
    false,
    'android',
    [
      'cacheCleanup',
      'contextMenus',
      'contextualIdentities',
      'indexedDBCleanup',
      // Needs the count on the icon.
      'keepDefaultIcon',
      'localStorageCleanup',
      'serviceWorkersCleanup',
      'showNumOfCookiesInIcon',
    ],
  ],
])('turns off what cannot work in %s', (_, isChrome, os, off) => {
  world.isChrome = isChrome;
  const all = Object.entries(DEFAULT_SETTINGS).map(([name, value]) => [
    name,
    typeof value === 'boolean' ? true : value,
  ]);
  const settings = normalizeSettings(Object.fromEntries(all), os);
  const names = Object.entries(settings)
    .filter(([, value]) => value === false)
    .map(([name]) => name);
  expect(names.sort()).toEqual(off);
});
