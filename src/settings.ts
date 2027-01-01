// SPDX-License-Identifier: MIT
import { isChrome, isFirefoxAndroid } from './services/browser';

export type Theme = 'auto' | 'light' | 'dark';

/** Every setting with its default, in the order of the settings page. */
export const DEFAULT_SETTINGS = {
  activeMode: false,
  /** In seconds. */
  delayBeforeClean: 15,
  discardedCleanup: false,
  domainChangeCleanup: false,
  enableGreyListCleanup: true,
  cleanCookiesFromOpenTabsOnStartup: false,
  cleanExpiredCookies: false,
  siteDataEmptyOnEnable: true,
  cacheCleanup: false,
  indexedDBCleanup: false,
  localStorageCleanup: false,
  serviceWorkersCleanup: false,
  contextualIdentities: false,
  contextualIdentitiesAutoRemove: true,
  statLogging: true,
  showNumOfCookiesInIcon: true,
  keepDefaultIcon: false,
  showNotificationAfterCleanup: true,
  manualNotifications: true,
  /** In seconds. */
  notificationOnScreen: 3,
  enableNewVersionPopup: false,
  sizePopup: 16,
  sizeSetting: 16,
  theme: 'auto' as Theme,
  contextMenus: true,
  debugMode: false,
};

export type Settings = Readonly<typeof DEFAULT_SETTINGS>;
export type SettingName = keyof Settings;

/** The names of the settings whose value is a T. */
export type SettingOf<T> = {
  [Name in SettingName]: Settings[Name] extends T ? Name : never;
}[SettingName];

export const isSettingName = (name: string): name is SettingName =>
  Object.hasOwn(DEFAULT_SETTINGS, name);

export const isTheme = (value: unknown): value is Theme =>
  value === 'auto' || value === 'light' || value === 'dark';

/**
 * A stored or imported value, or undefined if it is none for the setting: the text
 * "false", for example, would count as true. Old versions saved numbers as text.
 */
export const readSetting = (
  name: SettingName,
  value: unknown,
): boolean | number | string | undefined => {
  if (name === 'theme') return isTheme(value) ? value : undefined;
  if (typeof DEFAULT_SETTINGS[name] === 'boolean')
    return typeof value === 'boolean' ? value : undefined;
  const isNumber =
    typeof value === 'number' ||
    (typeof value === 'string' && value.trim() !== '');
  return isNumber && Number.isFinite(Number(value)) ? Number(value) : undefined;
};

const NOT_ON_FIREFOX_ANDROID = {
  cacheCleanup: false,
  contextMenus: false,
  contextualIdentities: false,
  indexedDBCleanup: false,
  localStorageCleanup: false,
  serviceWorkersCleanup: false,
  showNumOfCookiesInIcon: false,
} satisfies Partial<Settings>;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/**
 * Settings that are complete, valid, and off where they cannot work. The state only
 * ever holds such settings, so nothing acts on another value.
 */
export const normalizeSettings = (
  values: Readonly<Record<string, unknown>>,
  os: string | undefined,
): Settings => {
  const valid = Object.fromEntries(
    Object.keys(DEFAULT_SETTINGS)
      .filter(isSettingName)
      .map((name) => [name, readSetting(name, values[name])])
      .filter(([, value]) => value !== undefined),
  ) as Partial<Settings>;
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    ...valid,
    ...(isChrome() && { contextualIdentities: false }),
    ...(isFirefoxAndroid(os) && NOT_ON_FIREFOX_ANDROID),
  };
  return {
    ...settings,
    // From one second to the largest signed 32-bit number of milliseconds.
    delayBeforeClean: clamp(settings.delayBeforeClean, 1, 2147483),
    // Without the cookie count, the color of the icon has to show the list.
    keepDefaultIcon:
      settings.keepDefaultIcon && settings.showNumOfCookiesInIcon,
    // What the settings page offers. Nobody can read a page of size 0.
    sizePopup: clamp(settings.sizePopup, 10, 24),
    sizeSetting: clamp(settings.sizeSetting, 10, 24),
  };
};

/** The form of a setting in storage and in exported files. */
interface StoredSetting {
  name: string;
  value: unknown;
}

export const toStoredSettings = (settings: Settings): StoredSetting[] =>
  Object.entries(settings).map(([name, value]) => ({ name, value }));
