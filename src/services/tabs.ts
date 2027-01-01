// SPDX-License-Identifier: MIT
import { store } from '../store';
import { getCookiesOfTab, prepareCookie } from './cookies';
import { extractMainDomain, getHostname } from './domains';
import { showCookieCount, updateIcon } from './icon';
import { debugLog, logFailure } from './log';
import { scheduleCleanup } from './scheduler';
import { getSession, setSession } from './session';
import { rememberSite } from './visitedSites';

type Tab = browser.tabs.Tab;

const BLANK_PAGES = [
  'about:blank',
  'about:home',
  'about:newtab',
  'brave://newtab/',
  'chrome://newtab/',
  'edge://newtab/',
];
// A page often sets many cookies, and a tab changes several times while it loads.
const COOKIE_DELAY_MS = 250;
const TAB_DELAY_MS = 750;

let tabToDomain: Record<number, string> = {};

/** After the background was suspended. */
export const restoreTabs = async (): Promise<void> => {
  tabToDomain = (await getSession('tabToDomain')) ?? {};
};

const saveTabs = (): void => {
  logFailure(
    setSession({ tabToDomain }),
    'Could not save the domains of the tabs',
  );
};

/** Updates the icon, the title and the cookie count of a tab. */
const refreshTab = async (tab: Tab): Promise<void> => {
  if (getHostname(tab.url) === '') return;
  const { length } = await getCookiesOfTab(tab);
  const state = store.getState();
  await updateIcon(state, tab, length);
  if (state.settings.showNumOfCookiesInIcon)
    await showCookieCount(state, tab, length);
};

const waitingTabs = new Set<number>();

/** Refreshes a tab once its burst of changes is over. */
const refreshTabSoon = (tabId: number): void => {
  if (waitingTabs.has(tabId)) return;
  waitingTabs.add(tabId);
  setTimeout(() => {
    waitingTabs.delete(tabId);
    // Asks for the tab again: it may have navigated or closed.
    browser.tabs
      .get(tabId)
      .then(refreshTab)
      .catch((e: unknown) =>
        debugLog(store.getState(), `Could not refresh tab ${tabId}`, () => e),
      );
  }, TAB_DELAY_MS);
};

/** Returns whether a tab has left a site for another one, or for a blank page. */
const hasLeftSite = (tabId: number, { url = '' }: Tab): boolean => {
  const domain = extractMainDomain(getHostname(url));
  const previous = tabToDomain[tabId];
  if (domain === previous || (domain === '' && !BLANK_PAGES.includes(url)))
    return false;
  tabToDomain[tabId] = domain;
  saveTabs();
  return Boolean(previous);
};

export const onTabUpdated = async (
  tabId: number,
  { discarded, status, url }: browser.tabs._OnUpdatedChangeInfo,
  tab: Tab,
): Promise<void> => {
  if ([discarded, status, url].every((value) => value === undefined)) return;
  const state = store.getState();
  const { discardedCleanup, domainChangeCleanup } = state.settings;
  logFailure(rememberSite(state, tab), 'Could not remember a site');
  const isLoaded = tab.status === 'complete' && (status ?? url) !== undefined;
  if (isLoaded) refreshTabSoon(tabId);
  const hasLeft = isLoaded && hasLeftSite(tabId, tab);
  debugLog(state, `Tab ${tabId} changed`, () => ({
    discarded,
    hasLeft,
    status,
  }));
  if ((hasLeft && domainChangeCleanup) || (discarded && discardedCleanup))
    await scheduleCleanup();
};

export const onTabRemoved = async (tabId: number): Promise<void> => {
  if (tabId in tabToDomain) {
    Reflect.deleteProperty(tabToDomain, tabId);
    saveTabs();
  }
  await scheduleCleanup();
};

const changedDomains = new Set<string>();
let cookieTimer: ReturnType<typeof setTimeout> | undefined;

const refreshChangedTabs = async (): Promise<void> => {
  const domains = new Set(changedDomains);
  changedDomains.clear();
  cookieTimer = undefined;
  const tabs = await browser.tabs.query({ active: true, windowType: 'normal' });
  await Promise.all(
    tabs
      // A tab that is still loading is refreshed once it is complete.
      // One without an id, such as a developer tools window, would change all tabs.
      .filter(({ id, status, url }) => {
        const domain = extractMainDomain(getHostname(url));
        return id !== undefined && status === 'complete' && domains.has(domain);
      })
      .map(refreshTab),
  );
};

/** Keeps the cookie count of the active tabs right. */
export const onCookieChanged = ({
  cookie,
}: {
  cookie: browser.cookies.Cookie;
}): void => {
  changedDomains.add(prepareCookie(cookie).mainDomain);
  cookieTimer ??= setTimeout(
    () =>
      refreshChangedTabs().catch((e: unknown) =>
        debugLog(store.getState(), 'Could not refresh the tabs', () => e),
      ),
    COOKIE_DELAY_MS,
  );
};
