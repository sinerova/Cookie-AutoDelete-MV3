import {
  forgetCleanedSites,
  getVisitedSites,
  rememberOpenTabs,
  rememberSite,
  restoreVisitedSites,
} from '../../src/services/visitedSites';
import { fake, stateWith, tab } from '../helpers';

const state = stateWith({
  contextualIdentities: true,
  indexedDBCleanup: true,
  localStorageCleanup: true,
});
const inContainer = { cookieStoreId: 'firefox-container-1' };
const stores = new Set(['firefox-default', 'firefox-container-1']);

const local = () => fake().storage.local;
/** The list as it was saved last. */
const saved = () => local().data.visitedSites;
const origins = () => getVisitedSites().map(({ origin }) => origin);

beforeEach(() => restoreVisitedSites());

it('remembers a visited origin with its port, per container', async () => {
  await rememberSite(state, tab('http://localhost:3000/page?a=1'));
  await rememberSite(state, tab('https://a.com/', inContainer));
  expect(saved()).toEqual({
    'firefox-container-1': { 'https://a.com': [] },
    'firefox-default': { 'http://localhost:3000': [] },
  });
});

it('has the list back after the background was suspended', async () => {
  local().data.visitedSites = { 'firefox-default': { 'https://a.com': [] } };
  await restoreVisitedSites();
  expect(origins()).toEqual(['https://a.com']);
  await rememberSite(state, tab('https://a.com/again'));
  expect(local().set).not.toHaveBeenCalled();
});

it.each([
  ['a private window', state, tab('https://a.com', { incognito: true })],
  ['a local file', state, tab('file:///home/user/page.html')],
  ['a page of the browser', state, tab('about:config')],
  [
    'a container while containers are not cleaned',
    stateWith({ localStorageCleanup: true }),
    tab('https://a.com', inContainer),
  ],
  ['a site while no site data is cleaned', stateWith(), tab('https://a.com')],
])('does not remember %s', async (_, current, visited) => {
  await rememberSite(current, visited);
  expect(getVisitedSites()).toEqual([]);
  expect(local().set).not.toHaveBeenCalled();
});

it('keeps a site until every type that is switched on was cleaned', async () => {
  await rememberSite(state, tab('https://a.com'));
  const [{ cleanedTypes }] = getVisitedSites();
  cleanedTypes.push('LocalStorage');
  await forgetCleanedSites(state, stores);
  expect(saved()).toEqual({
    'firefox-default': { 'https://a.com': ['LocalStorage'] },
  });
  cleanedTypes.push('IndexedDB');
  await forgetCleanedSites(state, stores);
  expect(origins()).toEqual([]);
});

it('counts a visit during a cleanup as a new one', async () => {
  await rememberSite(state, tab('https://a.com'));
  const [{ cleanedTypes }] = getVisitedSites();
  await rememberSite(state, tab('https://a.com'));
  cleanedTypes.push('IndexedDB', 'LocalStorage');
  await forgetCleanedSites(state, stores);
  expect(origins()).toEqual(['https://a.com']);
});

it('saves a new visit to a site that was partly cleaned', async () => {
  await rememberSite(state, tab('https://a.com'));
  getVisitedSites()[0].cleanedTypes.push('LocalStorage');
  await forgetCleanedSites(state, stores);
  await rememberSite(state, tab('https://a.com'));
  expect(saved()).toEqual({ 'firefox-default': { 'https://a.com': [] } });
});

it('drops the oldest of too many sites', async () => {
  const many = Array.from({ length: 5000 }, (_, i) => `https://${i}.com`);
  local().data.visitedSites = {
    'firefox-default': Object.fromEntries(many.map((o) => [o, []])),
  };
  await restoreVisitedSites();
  await rememberSite(state, tab('https://new.com'));
  expect(origins()).toEqual([...many.slice(1), 'https://new.com']);
});

it('follows the settings: adds the open pages, and drops what is not cleaned any more', async () => {
  world.tabs = [
    tab('https://open.com'),
    tab('https://open.com', { ...inContainer, active: false }),
  ];
  await rememberOpenTabs(state);
  expect(origins()).toHaveLength(2);
  await rememberOpenTabs(stateWith({ localStorageCleanup: true }));
  expect(saved()).toEqual({ 'firefox-default': { 'https://open.com': [] } });
  await rememberOpenTabs(stateWith());
  expect(saved()).toEqual({});
});

it('reports a list that cannot be saved, and tries again', async () => {
  local().set.mockRejectedValueOnce(new Error('full'));
  await rememberSite(state, tab('https://a.com'));
  expect(takeErrors()).toHaveLength(1);
  await rememberSite(state, tab('https://a.com'));
  expect(saved()).toEqual({ 'firefox-default': { 'https://a.com': [] } });
});
