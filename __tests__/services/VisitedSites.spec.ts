/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */

import { initialState } from '../../src/redux/State';
import {
  forgetCleanedSites,
  getVisitedSites,
  rememberOpenTabs,
  rememberSite,
  restoreVisitedSites,
} from '../../src/services/VisitedSites';
import { browserName, SettingID, SiteDataType } from '../../src/typings/Enums';

const stateWith = (enabled: SettingID[], platformOs = 'linux'): State => ({
  ...initialState,
  cache: { browserDetect: browserName.Firefox, platformOs },
  settings: {
    ...initialState.settings,
    ...Object.fromEntries(enabled.map((name) => [name, { name, value: true }])),
  },
});
const state = stateWith([
  SettingID.CLEANUP_INDEXEDDB,
  SettingID.CLEANUP_LOCALSTORAGE,
  SettingID.CONTEXTUAL_IDENTITIES,
]);

const tab = (url: string, cookieStoreId = 'firefox-default') =>
  ({ cookieStoreId, incognito: false, url }) as browser.tabs.Tab;

/** The list as it was saved last. */
const saved = () =>
  global.browser.storage.local.set.mock.calls.at(-1)?.[0].visitedSites;
const origins = () => getVisitedSites().map((s) => s.preparedCookieDomain);

describe('VisitedSites', () => {
  beforeEach(async () => {
    global.browser.storage.local.get.mockResolvedValue({});
    global.browser.storage.local.set.mockResolvedValue(undefined);
    await restoreVisitedSites();
  });

  it('should remember a visited origin with its port, per container', async () => {
    await rememberSite(state, tab('http://localhost:3000/page?a=1'));
    await rememberSite(state, tab('https://a.com/', 'firefox-container-1'));
    expect(saved()).toEqual({
      'firefox-container-1': { 'https://a.com': [] },
      'firefox-default': { 'http://localhost:3000': [] },
    });
    expect(getVisitedSites()[0]).toMatchObject({
      domain: 'localhost',
      hostname: 'localhost',
      preparedCookieDomain: 'http://localhost:3000',
      storeId: 'firefox-default',
    });
  });

  it('should have the list back after the background was suspended', async () => {
    global.browser.storage.local.get.mockResolvedValue({
      visitedSites: { 'firefox-default': { 'https://a.com': [] } },
    });
    await restoreVisitedSites();
    expect(origins()).toEqual(['https://a.com']);
    await rememberSite(state, tab('https://a.com/again'));
    expect(global.browser.storage.local.set).not.toHaveBeenCalled();
  });

  it.each([
    [
      'a private window',
      state,
      { ...tab('https://a.com'), incognito: true } as browser.tabs.Tab,
    ],
    ['a local file', state, tab('file:///home/user/page.html')],
    ['a page of the browser', state, tab('about:config')],
    [
      'a container while containers are not cleaned',
      stateWith([SettingID.CLEANUP_LOCALSTORAGE]),
      tab('https://a.com', 'firefox-container-1'),
    ],
    [
      'a site while no site data is cleaned',
      stateWith([]),
      tab('https://a.com'),
    ],
    [
      'a site where the browser cannot clean site data',
      stateWith([SettingID.CLEANUP_CACHE], 'android'),
      tab('https://a.com'),
    ],
  ])('should not remember %s', async (_, currentState, visited) => {
    await rememberSite(currentState, visited);
    expect(getVisitedSites()).toEqual([]);
    expect(global.browser.storage.local.set).not.toHaveBeenCalled();
  });

  it('should keep a site until every type that is switched on was cleaned', async () => {
    await rememberSite(state, tab('https://a.com'));
    const [{ cleanedTypes }] = getVisitedSites();
    cleanedTypes?.push(SiteDataType.LOCALSTORAGE);
    await forgetCleanedSites(state);
    expect(saved()).toEqual({
      'firefox-default': { 'https://a.com': [SiteDataType.LOCALSTORAGE] },
    });
    cleanedTypes?.push(SiteDataType.INDEXEDDB);
    await forgetCleanedSites(state);
    expect(saved()).toEqual({});
  });

  it('should save a new visit to a site that was partly cleaned', async () => {
    await rememberSite(state, tab('https://a.com'));
    getVisitedSites()[0].cleanedTypes?.push(SiteDataType.LOCALSTORAGE);
    await forgetCleanedSites(state);
    await rememberSite(state, tab('https://a.com'));
    expect(saved()).toEqual({ 'firefox-default': { 'https://a.com': [] } });
  });

  it('should count a visit during a cleanup as a new one', async () => {
    await rememberSite(state, tab('https://a.com'));
    const [{ cleanedTypes }] = getVisitedSites();
    await rememberSite(state, tab('https://a.com'));
    cleanedTypes?.push(SiteDataType.INDEXEDDB, SiteDataType.LOCALSTORAGE);
    await forgetCleanedSites(state);
    expect(origins()).toEqual(['https://a.com']);
  });

  it('should drop the oldest of too many sites', async () => {
    const many = Array.from({ length: 5000 }, (_, i) => `https://${i}.com`);
    global.browser.storage.local.get.mockResolvedValue({
      visitedSites: {
        'firefox-default': Object.fromEntries(many.map((o) => [o, []])),
      },
    });
    await restoreVisitedSites();
    await rememberSite(state, tab('https://new.com'));
    expect(origins()).toEqual([...many.slice(1), 'https://new.com']);
  });

  it('should follow the settings: add the open pages, and drop what is not cleaned any more', async () => {
    global.browser.tabs.query.mockResolvedValue([
      tab('https://open.com'),
      tab('https://open.com', 'firefox-container-1'),
    ]);
    await rememberOpenTabs(state);
    expect(origins()).toEqual(['https://open.com', 'https://open.com']);
    await rememberOpenTabs(stateWith([SettingID.CLEANUP_LOCALSTORAGE]));
    expect(saved()).toEqual({ 'firefox-default': { 'https://open.com': [] } });
    await rememberOpenTabs(stateWith([]));
    expect(saved()).toEqual({});
  });

  it('should report a list that cannot be saved, and try again', async () => {
    global.browser.storage.local.set.mockRejectedValueOnce(new Error('full'));
    await rememberSite(state, tab('https://a.com'));
    expect(global.console.error).toHaveBeenCalledTimes(1);
    await rememberSite(state, tab('https://a.com'));
    expect(global.browser.storage.local.set).toHaveBeenCalledTimes(2);
  });
});
