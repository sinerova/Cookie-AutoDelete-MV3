/**
 * Light / dark mode for the popup and the settings pages.
 *
 * The preference ('auto' | 'light' | 'dark') is the `theme` setting. Bootstrap 5.3 colors
 * everything from the `data-bs-theme` attribute on <html>, so applying a theme only
 * sets that attribute. 'auto' follows the operating system / browser and flips live.
 * The last preference is cached in localStorage (these are DOM pages) so a page paints in
 * the right colors before the background has sent the state.
 */
import { SettingID } from '../typings/Enums';

export type ThemePreference = 'auto' | 'light' | 'dark';

export const THEME_CACHE_KEY = 'cadTheme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

/** Any unknown value (an old import, a damaged state) counts as 'auto'. */
export const normalizeTheme = (value: unknown): ThemePreference =>
  value === 'light' || value === 'dark' ? value : 'auto';

export const resolveTheme = (
  preference: ThemePreference,
  systemPrefersDark: boolean,
): 'light' | 'dark' =>
  preference === 'auto' ? (systemPrefersDark ? 'dark' : 'light') : preference;

const systemPrefersDark = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia(DARK_QUERY).matches;

const readCachedPreference = (): ThemePreference => {
  try {
    return normalizeTheme(window.localStorage.getItem(THEME_CACHE_KEY));
  } catch {
    return 'auto';
  }
};

const cachePreference = (preference: ThemePreference): void => {
  try {
    window.localStorage.setItem(THEME_CACHE_KEY, preference);
  } catch {
    // Storage can be unavailable; the theme then simply starts from 'auto'.
  }
};

export const applyTheme = (preference: ThemePreference): void => {
  document.documentElement.setAttribute(
    'data-bs-theme',
    resolveTheme(preference, systemPrefersDark()),
  );
};

let current: ThemePreference = 'auto';

const setPreference = (preference: ThemePreference): void => {
  current = preference;
  cachePreference(preference);
  applyTheme(preference);
};

/**
 * Applies the cached preference right away and keeps 'auto' in step with the system.
 * Call before the store resolves, then hand the store to `followStoreTheme`.
 */
export const initTheme = (): void => {
  current = readCachedPreference();
  applyTheme(current);
  if (typeof window.matchMedia === 'function') {
    window
      .matchMedia(DARK_QUERY)
      .addEventListener('change', () => applyTheme(current));
  }
};

/** Applies the `theme` setting of the store now and whenever it changes. */
export const followStoreTheme = (store: {
  getState: () => State;
  subscribe: (listener: () => void) => unknown;
}): void => {
  const read = () =>
    normalizeTheme(store.getState().settings[SettingID.THEME]?.value);
  setPreference(read());
  store.subscribe(() => {
    const next = read();
    if (next !== current) setPreference(next);
  });
};
