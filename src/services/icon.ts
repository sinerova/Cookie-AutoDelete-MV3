// SPDX-License-Identifier: MIT
import type { ListType, State } from '../types';
import { isChrome } from './browser';
import { getTabStoreId } from './cookies';
import { getHostname } from './domains';
import { matchExpression } from './lists';

type Tab = browser.tabs.Tab;
type IconDetails = Parameters<typeof browser.action.setIcon>[0];
type SetIcon = (details: IconDetails, callback: () => void) => void;
type Color = 'default' | 'red' | 'yellow';

const BADGE_COLORS = { default: 'blue', red: 'red', yellow: '#e6a32e' };

// Chrome resolves a relative path against the service worker script (bundles/).
const iconPath = (suffix: string): string =>
  browser.runtime.getURL(`icons/icon_48${suffix}.png`);

/** A tab may close before it is updated, which is not an error. */
const ignoreClosedTab = async (
  update: () => Promise<unknown>,
): Promise<void> => {
  try {
    await update();
  } catch {
    // The tab closed.
  }
};

/**
 * Chrome logs an error for a closed tab even when the promise is caught, unless a
 * callback reads lastError. Firefox accepts no callback.
 */
const setTabIcon = (details: IconDetails): Promise<unknown> =>
  isChrome()
    ? new Promise((resolve) => {
        const setIcon = browser.action.setIcon as SetIcon;
        setIcon(details, () => resolve(browser.runtime.lastError));
      })
    : ignoreClosedTab(() => browser.action.setIcon(details));

/** Grey while automatic cleaning is off. Android shows no icon. */
export const updateGlobalIcon = async ({
  os,
  settings,
}: State): Promise<void> => {
  if (os === 'android') return;
  const path = { 48: iconPath(settings.activeMode ? '' : '_greyscale') };
  await browser.action.setIcon({ path });
  const tabs = await browser.tabs.query({ windowType: 'normal' });
  await Promise.all(tabs.map(({ id }) => setTabIcon({ path, tabId: id })));
};

/** Shows a number of cookies on the icon, or none for 0. */
export const showCookieCount = async (
  { os }: State,
  { id: tabId }: Tab,
  count: number,
): Promise<void> => {
  if (os === 'android') return;
  const text = count === 0 ? '' : String(count);
  await ignoreClosedTab(() => browser.action.setBadgeText({ tabId, text }));
  await ignoreClosedTab(() =>
    browser.action.setBadgeTextColor({ color: 'white', tabId }),
  );
};

/** Red is for a site that no expression protects, unless it has no cookies to lose. */
const getColor = (
  hostname: string,
  listType: ListType | undefined,
  count: number | undefined,
): Color => {
  if (listType === 'GREY') return 'yellow';
  return hostname === '' || listType === 'WHITE' || count === 0
    ? 'default'
    : 'red';
};

const updateTitle = async (
  { os }: State,
  { id: tabId }: Tab,
  listType: ListType | undefined,
  count: number | undefined,
): Promise<void> => {
  const { name, version } = browser.runtime.getManifest();
  // Without a new count, keep the one in the current title.
  const cookies =
    count ??
    /\((\d+)\)$/.exec(await browser.action.getTitle({ tabId }))?.[1] ??
    0;
  await browser.action.setTitle({
    tabId,
    title: `${os === 'android' ? 'CAD' : name} ${version} [${listType ?? 'NO LIST'}] (${cookies})`,
  });
};

const updateTab = async (
  state: State,
  tab: Tab,
  count: number | undefined,
): Promise<void> => {
  const hostname = getHostname(tab.url);
  const { listType } =
    matchExpression(state, getTabStoreId(tab), hostname) ?? {};
  await ignoreClosedTab(() => updateTitle(state, tab, listType, count));
  if (state.os === 'android') return;
  const color = getColor(hostname, listType, count);
  const { activeMode, keepDefaultIcon } = state.settings;
  if (activeMode) {
    const suffix = keepDefaultIcon || color === 'default' ? '' : `_${color}`;
    await setTabIcon({ path: { 48: iconPath(suffix) }, tabId: tab.id });
  }
  await ignoreClosedTab(() =>
    browser.action.setBadgeBackgroundColor({
      color: BADGE_COLORS[color],
      tabId: tab.id,
    }),
  );
};

/** Shows which list a tab is on, and its number of cookies if that is known. */
export const updateIcon = async (
  state: State,
  tab?: Tab,
  count?: number,
): Promise<void> => {
  const tabs = tab
    ? [tab]
    : await browser.tabs.query({ active: true, windowType: 'normal' });
  await Promise.all(tabs.map((shown) => updateTab(state, shown, count)));
};
