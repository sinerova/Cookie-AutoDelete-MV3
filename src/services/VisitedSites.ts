/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */

import { SettingID, type SiteDataType } from '../typings/Enums';
import {
  CADCOOKIENAME,
  enabledSiteDataTypes,
  extractMainDomain,
  getHostname,
  getSetting,
  getTabCookieStoreId,
} from './Libs';

/**
 * Browsers list cookies, but not which sites hold other site data. So every
 * visited site is remembered until its site data has been cleaned:
 * cookieStoreId -> origin -> the types that were cleaned since the last visit.
 * Saved in storage.local, because site data outlives a browser session too.
 */
let sites: { [storeId: string]: { [origin: string]: SiteDataType[] } } = {};
let savedSites = '{}';
// Listed sites are not cleaned, so they stay. Do not let them pile up forever.
const MAX_SITES_PER_STORE = 5000;

const save = async (): Promise<void> => {
  const json = JSON.stringify(sites);
  if (json === savedSites) return;
  savedSites = json;
  try {
    await browser.storage.local.set({ visitedSites: sites });
  } catch (e) {
    savedSites = '';
    // eslint-disable-next-line no-console
    console.error('Cookie AutoDelete failed to save the visited sites', e);
  }
};

/** Whether site data is cleaned at all in this store. */
const isCleaned = (state: State, storeId: string): boolean =>
  enabledSiteDataTypes(state).length > 0 &&
  (!storeId.startsWith('firefox-container') ||
    Boolean(getSetting(state, SettingID.CONTEXTUAL_IDENTITIES)));

/** Returns whether the list changed, so that a tab event about a known site costs nothing. */
const add = (
  state: State,
  tab: Pick<browser.tabs.Tab, 'cookieStoreId' | 'incognito' | 'url'>,
): boolean => {
  const storeId = getTabCookieStoreId(tab);
  // Site data of private windows is never cleaned automatically, so an entry
  // would only leave a trace of the visit.
  if (tab.incognito || !isCleaned(state, storeId)) return false;
  if (!tab.url || !/^https?:/.test(tab.url)) return false;
  const origins = (sites[storeId] ??= {});
  const { origin } = new URL(tab.url);
  const cleanedTypes = origins[origin];
  // Always a new array, so that a cleanup still running does not mark this visit.
  origins[origin] = [];
  if (cleanedTypes) return cleanedTypes.length > 0;
  const all = Object.keys(origins);
  if (all.length > MAX_SITES_PER_STORE) delete origins[all[0]];
  return true;
};

/** Reloads the list after the background was suspended. */
export const restoreVisitedSites = async (): Promise<void> => {
  const saved = await browser.storage.local.get('visitedSites');
  sites = (saved?.visitedSites as typeof sites | undefined) ?? {};
  savedSites = JSON.stringify(sites);
};

export const rememberSite = async (
  state: State,
  tab: browser.tabs.Tab,
): Promise<void> => {
  // An empty savedSites means that the last save failed: try again.
  if (add(state, tab) || savedSites === '') await save();
};

/** For pages that no tab event will report, and after a change of settings. */
export const rememberOpenTabs = async (state: State): Promise<void> => {
  const tabs = await browser.tabs.query({});
  for (const storeId of Object.keys(sites)) {
    if (!isCleaned(state, storeId)) delete sites[storeId];
  }
  tabs.forEach((tab) => add(state, tab));
  await save();
};

/** The visited sites, in the form that a cleanup decides about. */
export const getVisitedSites = (): CookiePropertiesCleanup[] =>
  Object.entries(sites).flatMap(([storeId, origins]) =>
    Object.entries(origins).map(([origin, cleanedTypes]) => {
      const hostname = getHostname(origin);
      return {
        cleanedTypes,
        domain: new URL(origin).hostname,
        hostname,
        mainDomain: extractMainDomain(hostname),
        name: CADCOOKIENAME,
        preparedCookieDomain: origin,
        storeId,
      } as CookiePropertiesCleanup;
    }),
  );

/** Drops the sites that have nothing left to clean. */
export const forgetCleanedSites = async (state: State): Promise<void> => {
  const enabledTypes = enabledSiteDataTypes(state);
  for (const [storeId, origins] of Object.entries(sites)) {
    for (const [origin, cleanedTypes] of Object.entries(origins)) {
      if (enabledTypes.every((type) => cleanedTypes.includes(type))) {
        delete origins[origin];
      }
    }
    if (Object.keys(origins).length === 0) delete sites[storeId];
  }
  await save();
};
