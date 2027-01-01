// SPDX-License-Identifier: MIT
import type { RemoteStore } from '../bridge';
import { isTheme, type Theme } from '../settings';

const CACHE_KEY = 'cadTheme';

let theme: Theme = 'auto';
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

// The storage of a damaged profile fails. Then the page starts with the system's theme.
const readCache = (): string | null => {
  try {
    return window.localStorage.getItem(CACHE_KEY);
  } catch {
    return null;
  }
};
const writeCache = (): void => {
  try {
    window.localStorage.setItem(CACHE_KEY, theme);
  } catch {
    // It is only a cache.
  }
};

const applyTheme = (): void => {
  const automatic = systemTheme.matches ? 'dark' : 'light';
  document.documentElement.dataset.bsTheme =
    theme === 'auto' ? automatic : theme;
};

/**
 * Applies the theme that was used last, so that the page does not flash while it
 * waits for the settings, and follows the system.
 */
export const initTheme = (): void => {
  const cached = readCache();
  if (isTheme(cached)) theme = cached;
  applyTheme();
  systemTheme.addEventListener('change', applyTheme);
};

/** Applies the theme of the settings, now and whenever it changes. */
export const followTheme = ({ getState, subscribe }: RemoteStore): void => {
  const update = () => {
    if (theme === getState().settings.theme) return;
    theme = getState().settings.theme;
    writeCache();
    applyTheme();
  };
  update();
  subscribe(update);
};
