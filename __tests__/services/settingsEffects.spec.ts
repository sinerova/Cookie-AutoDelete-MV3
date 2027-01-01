import { watchSettings } from '../../src/services/settingsEffects';
import { getVisitedSites } from '../../src/services/visitedSites';
import type { Settings } from '../../src/settings';
import { store } from '../../src/store';
import { fake, getState, settle, startStore, tab } from '../helpers';

const removals = () =>
  (fake().browsingData.remove.mock.calls as unknown as [object, object][]).map(
    ([options, types]) => [options, ...Object.keys(types)],
  );
const change = async (settings: Partial<Settings>) => {
  store.dispatch({ settings, type: 'updateSettings' });
  await settle();
};
const start = (...args: Parameters<typeof startStore>) => {
  startStore(...args);
  watchSettings();
};

beforeEach(() => {
  jest.useFakeTimers();
});

describe('a type of site data that is switched on', () => {
  it('is emptied, because nobody knows which sites it is from', async () => {
    start();
    await change({ localStorageCleanup: true });
    expect(removals()).toEqual([[{ since: 0 }, 'localStorage']]);
    await change({ debugMode: true });
    expect(removals()).toHaveLength(1);
  });

  it('is kept if the user wants that, also when one import sets both', async () => {
    start();
    await change({ cacheCleanup: true, siteDataEmptyOnEnable: false });
    expect(removals()).toEqual([]);
  });

  it.each([
    ['a wrong value', undefined, 'false'],
    ['a platform that cannot clean it', 'android', true],
  ])('is not touched for %s', async (_, os, value) => {
    start({}, { os });
    await change({ cacheCleanup: value as boolean });
    expect(getState().settings.cacheCleanup).toBe(false);
    expect(removals()).toEqual([]);
  });

  it('remembers the pages that are open', async () => {
    world.tabs = [tab('https://a.com')];
    start();
    await change({ localStorageCleanup: true });
    expect(getVisitedSites()).toMatchObject([{ origin: 'https://a.com' }]);
  });

  it('does not stop the other changes when it cannot be emptied', async () => {
    fake().browsingData.remove.mockRejectedValue(new Error('broken'));
    start();
    await change({ activeMode: true, localStorageCleanup: true });
    expect(takeErrors()).toHaveLength(1);
    expect(fake().notifications.create).toHaveBeenCalledTimes(1);
    expect(fake().action.setIcon).toHaveBeenCalled();
  });
});

it('turning automatic cleaning off cancels a cleanup and greys the icon', async () => {
  start({ activeMode: true });
  fake().storage.session.data.pendingCleanupAt = 1;
  await change({ activeMode: false });
  expect(fake().storage.session.data).toEqual({});
  expect(fake().action.setIcon).toHaveBeenCalledWith({
    path: { 48: expect.stringContaining('greyscale') },
  });
  // The checkbox in the menu follows.
  expect(fake().contextMenus.create).toHaveBeenCalledWith(
    expect.objectContaining({ checked: false, id: 'cad-active-mode' }),
    expect.any(Function),
  );
});

it('turning the menus off removes them', async () => {
  start();
  await change({ contextMenus: false });
  expect(fake().contextMenus.removeAll).toHaveBeenCalledTimes(1);
  expect(fake().contextMenus.create).not.toHaveBeenCalled();
});

it('turning the cookie count off clears it in every tab', async () => {
  world.tabs = [tab('https://a.com'), tab('https://b.com', { id: 8 })];
  start();
  await change({ showNumOfCookiesInIcon: false });
  expect(fake().action.setBadgeText.mock.calls).toEqual([
    [{ tabId: 7, text: '' }],
    [{ tabId: 8, text: '' }],
  ]);
});

it('turning containers on loads their names', async () => {
  world.containers = [{ cookieStoreId: 'firefox-container-1', name: 'Work' }];
  start();
  await change({ contextualIdentities: true });
  expect(getState().containerNames).toMatchObject({
    'firefox-container-1': 'Work',
  });
});

it('a changed list updates the icon, and other changes do nothing', async () => {
  world.tabs = [tab('https://a.com')];
  start();
  store.dispatch({ type: 'resetCounters' });
  await settle();
  expect(fake().action.setTitle).not.toHaveBeenCalled();
  store.dispatch({
    expressions: [{ expression: 'a.com', listType: 'WHITE', storeId: '' }],
    type: 'addExpressions',
  });
  await settle();
  expect(fake().action.setTitle).toHaveBeenCalledWith({
    tabId: 7,
    title: 'Cookie AutoDelete 4.9 [WHITE] (0)',
  });
});

it('a change that fails is logged, and the next one still applies', async () => {
  start();
  fake().contextMenus.removeAll.mockRejectedValueOnce(new Error('broken'));
  await change({ contextMenus: false });
  expect(takeErrors()).toEqual([expect.stringContaining('broken')]);
  await change({ contextMenus: true });
  expect(fake().contextMenus.create).toHaveBeenCalled();
});
