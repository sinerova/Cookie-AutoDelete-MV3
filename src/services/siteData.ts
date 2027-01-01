// SPDX-License-Identifier: MIT
import { t } from '../i18n';
import type { SiteDataType, State } from '../types';
import { isChrome } from './browser';
import { debugLog, logError } from './log';
import { notifyError } from './notifications';

/** What the browser calls each type, which its setting and texts are named after. */
const BROWSER_NAMES = {
  Cache: 'cache',
  IndexedDB: 'indexedDB',
  LocalStorage: 'localStorage',
  ServiceWorkers: 'serviceWorkers',
} as const satisfies Record<SiteDataType, string>;

export const SITE_DATA_TYPES: readonly SiteDataType[] = [
  'Cache',
  'IndexedDB',
  'LocalStorage',
  'ServiceWorkers',
];

export const cleanupSetting = (type: SiteDataType) =>
  `${BROWSER_NAMES[type]}Cleanup` as const;

export const siteDataText = (type: SiteDataType): string =>
  t(`${BROWSER_NAMES[type]}Text`);

export const enabledSiteDataTypes = ({
  settings,
}: Pick<State, 'settings'>): SiteDataType[] =>
  SITE_DATA_TYPES.filter((type) => settings[cleanupSetting(type)]);

/** Firefox can clean these in one container. It rejects a cookieStoreId for others. */
export const isCleanedPerContainer = (type: SiteDataType): boolean =>
  !isChrome() && (type === 'IndexedDB' || type === 'LocalStorage');

/**
 * Removes one type of site data, and reports a failure. Files that sites store with
 * the Cache API or in their private file system are types of their own in Chrome.
 * Firefox rejects a request with a type it does not know.
 */
export const removeSiteData = async (
  state: Pick<State, 'settings'>,
  type: SiteDataType,
  options: browser.browsingData.RemovalOptions & { origins?: string[] },
): Promise<boolean> => {
  debugLog(state, `Removing ${type}`, () => options);
  try {
    const types: Record<string, boolean> = { [BROWSER_NAMES[type]]: true };
    if (isChrome() && type === 'Cache') types.cacheStorage = true;
    if (isChrome() && type === 'IndexedDB') types.fileSystems = true;
    await browser.browsingData.remove(options, types);
    return true;
  } catch (e) {
    logError(`Could not remove ${type}`, e);
    notifyError(state, e);
    return false;
  }
};

/** Removes one type of site data of some sites. */
export const removeDataOfSites = async (
  state: Pick<State, 'settings'>,
  type: SiteDataType,
  sites: string[],
  cookieStoreId?: string,
): Promise<boolean> => {
  // Without any site, the request would be for the data of all sites.
  if (sites.length === 0) return false;
  return removeSiteData(state, type, {
    [isChrome() ? 'origins' : 'hostnames']: sites,
    // Without it, Firefox cleans the site in every container.
    ...(cookieStoreId !== undefined &&
      isCleanedPerContainer(type) && { cookieStoreId }),
  });
};
