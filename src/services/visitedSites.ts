/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */

import type { SiteDataType, State } from '../types';
import { getTabStoreId } from './cookies';
import { logError } from './log';
import { enabledSiteDataTypes } from './siteData';

export interface VisitedSite {
  origin: string;
  storeId: string;
  /** The types that were cleaned since the last visit. A cleanup adds to it. */
  cleanedTypes: SiteDataType[];
}

/**
 * Browsers list cookies, but not which sites hold other site data. So every
 * visited site is remembered until its site data has been cleaned:
 * cookieStoreId -> origin -> the types that were cleaned since the last visit.
 * Saved in storage.local, because site data outlives a browser session too.
 */
type Sites = Record<string, Record<string, SiteDataType[]>>;
let sites: Sites = {};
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
    logError('Could not save the visited sites', e);
  }
};

/** Whether site data is cleaned at all in this store. */
const isCleaned = (state: State, storeId: string): boolean =>
  enabledSiteDataTypes(state).length > 0 &&
  (!storeId.startsWith('firefox-container') ||
    state.settings.contextualIdentities);

/** Returns whether the list changed, so that a tab event about a known site costs nothing. */
const add = (
  state: State,
  tab: Pick<browser.tabs.Tab, 'cookieStoreId' | 'incognito' | 'url'>,
): boolean => {
  const storeId = getTabStoreId(tab);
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
  const [oldest] = all;
  if (oldest !== undefined && all.length > MAX_SITES_PER_STORE)
    Reflect.deleteProperty(origins, oldest);
  return true;
};

/** Reloads the list after the background was suspended. */
export const restoreVisitedSites = async (): Promise<void> => {
  const { visitedSites } = await browser.storage.local.get('visitedSites');
  sites = (visitedSites as Sites | undefined) ?? {};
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
  sites = Object.fromEntries(
    Object.entries(sites).filter(([storeId]) => isCleaned(state, storeId)),
  );
  for (const tab of tabs) add(state, tab);
  await save();
};

export const getVisitedSites = (): VisitedSite[] =>
  Object.entries(sites).flatMap(([storeId, origins]) =>
    Object.entries(origins).map(([origin, cleanedTypes]) => ({
      cleanedTypes,
      origin,
      storeId,
    })),
  );

/**
 * Drops the sites that have nothing left to clean, and those of containers that are
 * gone: the browser has deleted what they held.
 */
export const forgetCleanedSites = async (
  state: State,
  storeIds: ReadonlySet<string>,
): Promise<void> => {
  const enabledTypes = enabledSiteDataTypes(state);
  const hasMore = ([, cleanedTypes]: [string, SiteDataType[]]) =>
    enabledTypes.some((type) => !cleanedTypes.includes(type));
  sites = Object.fromEntries(
    Object.entries(sites)
      .filter(([storeId]) => storeIds.has(storeId))
      .map(([storeId, origins]) => [
        storeId,
        Object.fromEntries(Object.entries(origins).filter(hasMore)),
      ]),
  );
  await save();
};
