import { toSavedState } from '../src/savedState';
import type { Store } from '../src/store';
import type { Settings } from '../src/settings';
import type { ActivityLog, State } from '../src/types';
import { cookie, fake, rule, stateWith, tab } from './helpers';

/**
 * The background can be suspended and woken at any time. These tests load the real
 * entry point, as a wake-up does, and look at what it does in a new browser session
 * and after a plain wake-up.
 */
const local = () => fake().storage.local;
const session = () => fake().storage.session;
const pass = (ms = 0) => jest.advanceTimersByTimeAsync(ms);
const titles = () =>
  (fake().action.setTitle.mock.calls as unknown as [{ title: string }][]).map(
    ([{ title }]) => title,
  );

const load = async (): Promise<Store> => {
  let modules: { store: Store } | undefined;
  jest.isolateModules(() => {
    require('../src/background');
    modules = require('../src/store');
  });
  await pass();
  return (modules as { store: Store }).store;
};
const save = (settings: Partial<Settings> = {}, more: Partial<State> = {}) => {
  local().data.state = toSavedState(stateWith(settings, more));
};
const wake = () => {
  session().data.cadSessionStarted = true;
  return load();
};

beforeEach(() => {
  jest.useFakeTimers();
  world.isChrome = true;
});

describe('listeners', () => {
  // One that is added later does not wake the background.
  it('are all there at once, and wait for the store', async () => {
    save({ activeMode: true });
    const { get } = local();
    const real = get.getMockImplementation() as typeof get;
    const answers: (() => void)[] = [];
    get.mockImplementation(async (keys) => {
      await new Promise<void>((resolve) => answers.push(resolve));
      return real(keys);
    });
    const loading = wake();
    const { alarms, contextMenus, contextualIdentities, cookies } = fake();
    const { runtime, tabs } = fake();
    for (const event of [
      alarms.onAlarm,
      contextMenus.onClicked,
      contextualIdentities.onCreated,
      contextualIdentities.onRemoved,
      contextualIdentities.onUpdated,
      cookies.onChanged,
      runtime.onConnect,
      runtime.onInstalled,
      runtime.onStartup,
      tabs.onRemoved,
      tabs.onUpdated,
    ])
      expect(event.addListener).toHaveBeenCalledTimes(1);
    tabs.onRemoved.emit(1);
    await pass();
    expect(alarms.create).not.toHaveBeenCalled();
    for (const answer of answers) answer();
    await loading;
    await pass();
    expect(alarms.create).toHaveBeenCalledTimes(1);
  });

  it('do without the events that a platform does not have', async () => {
    Object.assign(browser, {
      contextMenus: undefined,
      contextualIdentities: undefined,
    });
    world.os = 'android';
    world.isChrome = false;
    await load();
    expect(titles().at(-1)).toContain('READY');
  });

  it('filter the changes of tabs in Firefox, and not in Chrome, which throws', async () => {
    await wake();
    const { addListener } = fake().tabs.onUpdated;
    expect(addListener.mock.lastCall).toHaveLength(1);
    world.isChrome = false;
    await wake();
    expect(addListener.mock.lastCall?.[1]).toEqual({
      properties: ['discarded', 'status', 'url'],
    });
  });

  it('log a failure', async () => {
    await wake();
    fake().runtime.openOptionsPage.mockRejectedValue(new Error('broken'));
    fake().runtime.onInstalled.emit({ reason: 'install' });
    await pass();
    expect(takeErrors()).toEqual([expect.stringContaining('broken')]);
  });
});

describe('a new browser session', () => {
  it('prepares everything once, and remembers that', async () => {
    save({}, { cookieDeletedCounterSession: 5, cookieDeletedCounterTotal: 9 });
    const store = await load();
    expect(titles()).toEqual([
      expect.stringContaining('[STARTING UP...]'),
      expect.stringContaining('[READY]'),
    ]);
    expect(fake().contextMenus.removeAll).toHaveBeenCalledTimes(1);
    expect(store.getState()).toMatchObject({
      cookieDeletedCounterSession: 0,
      cookieDeletedCounterTotal: 9,
      os: 'linux',
    });
    expect(local().data.state).toBe(toSavedState(store.getState()));
    expect(session().data).toEqual({ cadSessionStarted: true });
  });

  it('remembers the pages that are open', async () => {
    save({ localStorageCleanup: true });
    world.tabs = [tab('http://site.test:81/a')];
    await load();
    expect(local().data.visitedSites).toEqual({
      '0': { 'http://site.test:81': [] },
    });
  });

  it('starts again after a wake-up if its state could not be saved', async () => {
    local().set.mockRejectedValue(new Error('full'));
    await load();
    expect(takeErrors()).not.toEqual([]);
    expect(session().data).toEqual({});
  });
});

describe('a wake-up', () => {
  it('only restores the state', async () => {
    save({ activeMode: true }, { cookieDeletedCounterSession: 5 });
    const store = await wake();
    expect(store.getState().cookieDeletedCounterSession).toBe(5);
    expect(titles()).toEqual([]);
    expect(fake().contextMenus.removeAll).not.toHaveBeenCalled();
    await pass(1000);
    expect(local().set).not.toHaveBeenCalled();
  });

  it('runs a cleanup that came due, without keeping the popup waiting', async () => {
    save({ activeMode: true });
    session().data.pendingCleanupAt = Date.now() - 1000;
    fake().cookies.getAllCookieStores.mockReturnValue(
      new Promise(() => undefined),
    );
    await wake();
    expect(fake().cookies.getAllCookieStores).toHaveBeenCalledTimes(1);
    const port = {
      name: 'cad-store',
      onDisconnect: { addListener: jest.fn() },
      onMessage: { addListener: jest.fn() },
      postMessage: jest.fn(),
    };
    fake().runtime.onConnect.emit(port);
    await pass();
    expect(port.postMessage).toHaveBeenCalledTimes(1);
    // A command of the page reaches the store.
    const [[send]] = port.onMessage.addListener.mock.calls;
    send({ settings: { debugMode: true }, type: 'updateSettings' });
    await pass();
    expect(port.postMessage).toHaveBeenLastCalledWith({
      settings: expect.objectContaining({ debugMode: true }),
    });
  });
});

describe('the start of the browser', () => {
  const start = async (settings: Partial<Settings>) => {
    save(
      { activeMode: true, showNotificationAfterCleanup: false, ...settings },
      { lists: { default: [rule('grey.com', 'GREY')] } },
    );
    world.cookies = [cookie('a', 'grey.com')];
    await wake();
    fake().runtime.onStartup.emit();
    await pass();
    return world.cookies.length;
  };

  it('cleans the sites on the greylist', async () => {
    expect(await start({})).toBe(0);
  });

  it.each([
    ['automatic cleaning is off', { activeMode: false }, []],
    ['that is off', { enableGreyListCleanup: false }, []],
    ['they are open', {}, ['https://grey.com']],
    ['Firefox offers to restore the session', {}, ['about:sessionrestore']],
  ])('keeps them when %s', async (_, settings, urls) => {
    world.tabs = urls.map((url) => tab(url));
    expect(await start(settings)).toBe(1);
  });

  it('cleans open ones too, if that is on', async () => {
    world.tabs = [tab('https://grey.com')];
    expect(await start({ cleanCookiesFromOpenTabsOnStartup: true })).toBe(0);
  });
});

it.each([
  ['install', false, 1],
  ['update', false, 0],
  ['update', true, 1],
])(
  'opens the settings after an %s (setting: %p): %p',
  async (reason, enableNewVersionPopup, times) => {
    save({ enableNewVersionPopup });
    await wake();
    fake().runtime.onInstalled.emit({ reason });
    await pass();
    expect(fake().runtime.openOptionsPage).toHaveBeenCalledTimes(times);
  },
);

describe('saving', () => {
  const log = (dateTime: string, size = 10) =>
    ({
      dateTime,
      recentlyCleaned: 1,
      siteDataCleaned: true,
      storeIds: { default: 'x'.repeat(size) },
    }) as unknown as ActivityLog;
  const saved = () => JSON.parse(String(local().data.state));

  it('waits for a burst of changes to end, and skips what changes nothing', async () => {
    const store = await wake();
    await pass(1000);
    local().set.mockClear();
    for (const delayBeforeClean of [1, 2, 3])
      store.dispatch({
        settings: { delayBeforeClean },
        type: 'updateSettings',
      });
    await pass(250);
    expect(local().set).toHaveBeenCalledTimes(1);
    expect(saved().settings.delayBeforeClean.value).toBe(3);
    store.dispatch({ type: 'resetCounters' });
    await pass(250);
    expect(local().set).toHaveBeenCalledTimes(1);
  });

  it('ends with the latest state, however slow a write is', async () => {
    const store = await wake();
    const real = local().set.getMockImplementation() as jest.Mock;
    const debug = (debugMode: boolean) =>
      store.dispatch({ settings: { debugMode }, type: 'updateSettings' });
    debug(false);
    await pass(250);
    let finish!: () => void;
    local().set.mockImplementationOnce(async (items) => {
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      return real(items);
    });
    debug(true);
    await pass(250);
    debug(false);
    await pass(250);
    finish();
    await pass(250);
    expect(saved().settings.debugMode.value).toBe(false);
  });

  it('saves everything else when the log cannot be saved, and tries that again', async () => {
    const store = await wake();
    const real = local().set.getMockImplementation() as jest.Mock;
    local().set.mockImplementation(async (items: object) => {
      if ('activityLog' in items) throw new Error('QUOTA_BYTES exceeded');
      return real(items);
    });
    store.dispatch({ log: log('1'), type: 'cleanedUp' });
    await pass(250);
    expect(saved().cookieDeletedCounterTotal).toBe(1);
    expect(saved()).not.toHaveProperty('activityLog');
    expect(takeErrors()).toHaveLength(1);
    local().set.mockImplementation(real);
    store.dispatch({ type: 'resetCounters' });
    await pass(250);
    expect(local().data.activityLog).toHaveLength(1);
  });

  it('drops the oldest entries of a log that is too large', async () => {
    const store = await wake();
    const size = 2 * 1024 * 1024;
    for (const day of ['1', '2', '3'])
      store.dispatch({ log: log(day, size), type: 'cleanedUp' });
    await pass(250);
    const entries = local().data.activityLog as ActivityLog[];
    expect(entries.map(({ dateTime }) => dateTime)).toEqual(['3', '2']);
  });

  it('moves the log out of a state of version 4.2.0', async () => {
    const entries = [log('old')];
    local().data.state = JSON.stringify({ activityLog: entries });
    await load();
    expect(local().data.activityLog).toEqual(entries);
    expect(saved()).not.toHaveProperty('activityLog');
  });
});
