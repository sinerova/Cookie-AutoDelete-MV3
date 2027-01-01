// SPDX-License-Identifier: MIT
import { t } from '../i18n';
import type { SiteDataType, State } from '../types';
import { isChrome } from './browser';
import {
  getCookies,
  getCookiesOfTab,
  getTabStoreId,
  prepareCookie,
  removeCookies,
} from './cookies';
import { cleanupDomains, getHostname } from './domains';
import { notify, notifyError } from './notifications';
import { removeDataOfSites, SITE_DATA_TYPES, siteDataText } from './siteData';

/** What the popup and the right-click menu can clean for the site in a tab. */
export type ManualCleanup = 'All' | 'Cookies' | SiteDataType;
export const MANUAL_CLEANUPS: readonly ManualCleanup[] = [
  'All',
  'Cache',
  'Cookies',
  'IndexedDB',
  'LocalStorage',
  'ServiceWorkers',
];

type Tab = browser.tabs.Tab;
type Settings = Pick<State, 'settings'>;

/** Reports a cleanup that the user asked for, unless that is switched off. */
const report = (state: Settings, message: string, title?: string): void => {
  if (state.settings.manualNotifications) notify(state, message, title);
};

const cleanCookies = async (state: Settings, tab: Tab): Promise<boolean> => {
  const names = [t('cookiesText'), getHostname(tab.url)];
  const cookies = await getCookiesOfTab(tab);
  if (cookies.length === 0) {
    report(state, t('manualCleanNothing', ...names));
    return false;
  }
  const results = await removeCookies(
    cookies.map(prepareCookie),
    await getCookies(getTabStoreId(tab)),
  );
  const removed = results.filter((r) => r.status === 'fulfilled' && r.value);
  const counts = [String(removed.length), String(cookies.length)];
  report(
    state,
    `${t('manualCleanSuccess', ...names)}\n${t('manualCleanRemoved', ...counts)}`,
  );
  return removed.length > 0;
};

/** Clears the local and session storage from inside the page. */
const cleanPageStorage = async (
  state: Settings,
  tab: Tab,
): Promise<boolean> => {
  const names = [t('localStorageText'), getHostname(tab.url)];
  try {
    if (tab.id === undefined) throw new Error('Tab has no id.');
    const frames = await browser.scripting.executeScript({
      // Runs inside the page, so it must be self-contained.
      func: () => {
        // eslint-disable-next-line no-restricted-globals -- the page's window
        const { localStorage, sessionStorage } = window;
        const counts = [localStorage.length, sessionStorage.length] as const;
        localStorage.clear();
        sessionStorage.clear();
        return counts;
      },
      target: { tabId: tab.id },
    });
    const count = (i: 0 | 1) =>
      String(frames.reduce((sum, { result }) => sum + (result?.[i] ?? 0), 0));
    report(
      state,
      [
        t('manualCleanSuccess', ...names),
        t('removeStorageCount', count(0), t('localStorageText')),
        t('removeStorageCount', count(1), t('sessionStorageText')),
      ].join('\n'),
    );
    return true;
  } catch (e) {
    notifyError(state, e);
    notify(state, t('manualCleanNothing', ...names));
    return false;
  }
};

const cleanSiteData = async (
  state: Settings,
  types: readonly SiteDataType[],
  tab: Tab,
): Promise<boolean> => {
  // Chrome's browsingData API only reaches the regular profile, and Firefox's
  // skips IndexedDB in private windows.
  const reachable = types.filter(
    (type) => !tab.incognito || (!isChrome() && type !== 'IndexedDB'),
  );
  if (reachable.length === 0) {
    report(state, t('incognitoSiteDataText'));
    return false;
  }
  const { host, origin, port, protocol } = new URL(tab.url ?? '');
  if (protocol === 'file:') return false;
  const domains = cleanupDomains(getHostname(tab.url));
  // Browsers keep site data per port, and a hostname has none.
  if (port) domains.push(isChrome() ? origin : host);
  const removed = await Promise.all(
    reachable.map((type) =>
      removeDataOfSites(state, type, domains, tab.cookieStoreId),
    ),
  );
  const cleaned = reachable.filter((_, i) => removed[i]).map(siteDataText);
  // What failed has been reported.
  if (cleaned.length === 0) return false;
  report(
    state,
    t('activityLogSiteDataDomainsText', cleaned.join(', '), domains.join(', ')),
    t('notificationTitleSiteData'),
  );
  return true;
};

/** Cleans the site in a tab. Returns whether anything was removed. */
export const cleanSiteOfTab = async (
  state: Settings,
  what: ManualCleanup,
  tab: Tab,
): Promise<boolean> => {
  if (getHostname(tab.url) === '') return false;
  switch (what) {
    case 'Cookies':
      return cleanCookies(state, tab);
    case 'LocalStorage':
      return cleanPageStorage(state, tab);
    case 'All': {
      const siteData = await cleanSiteData(state, SITE_DATA_TYPES, tab);
      const cookies = await cleanCookies(state, tab);
      const storage = await cleanPageStorage(state, tab);
      return siteData || cookies || storage;
    }
    case 'Cache':
    case 'IndexedDB':
    case 'ServiceWorkers':
      return cleanSiteData(state, [what], tab);
  }
};
