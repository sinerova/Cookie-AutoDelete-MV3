/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */

import { when } from 'jest-when';
import type { AppStore } from '../src/services/StoreUser';
import { SettingID } from '../src/typings/Enums';
import { ReduxConstants } from '../src/typings/ReduxConstants';

/**
 * The MV3 background can be suspended and woken at any time. These tests load
 * the real entry point (as a new script execution, like a wake-up) and check
 * what runs on a new browser session versus on a plain wake.
 */

const flush = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
};

const loadBackground = async (opts: {
  sessionStarted: boolean;
  state?: unknown;
  pendingCleanupAt?: number;
  openTabs?: unknown[];
}) => {
  global.browser.storage.local.get.mockResolvedValue(
    opts.state ? { state: JSON.stringify(opts.state) } : {},
  );
  global.browser.storage.session.get.mockImplementation(async (key: string) => {
    if (key === 'cadSessionStarted') {
      return opts.sessionStarted ? { cadSessionStarted: true } : {};
    }
    if (key === 'pendingCleanupAt' && opts.pendingCleanupAt !== undefined) {
      return { pendingCleanupAt: opts.pendingCleanupAt };
    }
    return {};
  });
  global.browser.storage.session.set.mockResolvedValue(undefined);
  global.browser.storage.session.remove.mockResolvedValue(undefined);
  global.browser.runtime.getURL.mockReturnValue('chrome-extension://abc/');
  global.browser.runtime.getManifest.mockReturnValue({
    name: 'CAD',
    version: '4.0.0',
  });
  global.browser.runtime.getPlatformInfo.mockResolvedValue({
    arch: 'x86-64',
    os: 'win',
  });
  when(global.browser.tabs.query)
    .calledWith(expect.anything())
    .mockResolvedValue([] as never);
  when(global.browser.tabs.query)
    .calledWith({})
    .mockResolvedValue((opts.openTabs ?? []) as never);
  global.browser.contextMenus.removeAll.mockResolvedValue(undefined);
  global.browser.alarms.clear.mockResolvedValue(true);
  let getStore: () => AppStore = () => {
    throw new Error('background did not initialize');
  };
  jest.isolateModules(() => {
    require('../src/background');
    const StoreUser = require('../src/services/StoreUser').default;
    class TestStore extends StoreUser {
      public static get(): AppStore {
        return StoreUser.store;
      }
    }
    getStore = () => TestStore.get();
  });
  await flush();
  return getStore();
};

const stateWith = (settings: { [id: string]: Setting['value'] }): State => {
  const { initialState } = require('../src/redux/State');
  return {
    ...initialState,
    settings: {
      ...initialState.settings,
      ...Object.fromEntries(
        Object.entries(settings).map(([name, value]) => [
          name,
          { name, value },
        ]),
      ),
    },
  };
};

const titles = () =>
  global.browser.action.setTitle.mock.calls.map(
    ([details]: [{ title: string }]) => details.title,
  );

describe('background (MV3 lifecycle)', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('should register every listener synchronously, before the store is ready', () => {
    // Nothing resolves yet: storage.local.get never answers.
    global.browser.storage.local.get.mockReturnValue(
      new Promise(() => undefined),
    );
    global.browser.storage.session.get.mockReturnValue(
      new Promise(() => undefined),
    );
    jest.isolateModules(() => {
      require('../src/background');
    });
    expect(global.browser.runtime.onConnect.addListener).toHaveBeenCalled();
    expect(global.browser.runtime.onStartup.addListener).toHaveBeenCalled();
    expect(global.browser.runtime.onInstalled.addListener).toHaveBeenCalled();
    expect(global.browser.tabs.onUpdated.addListener).toHaveBeenCalled();
    expect(global.browser.tabs.onRemoved.addListener).toHaveBeenCalled();
    expect(global.browser.cookies.onChanged.addListener).toHaveBeenCalled();
    expect(global.browser.alarms.onAlarm.addListener).toHaveBeenCalled();
    expect(
      global.browser.contextMenus.onClicked.addListener,
    ).toHaveBeenCalled();
    expect(
      global.browser.contextualIdentities.onCreated.addListener,
    ).toHaveBeenCalled();
  });

  it.each([
    ['moz-extension://abc/', true],
    ['chrome-extension://abc/', false],
  ])(
    'should filter tabs.onUpdated only where the browser supports it (%s)',
    (url, filtered) => {
      global.browser.storage.local.get.mockReturnValue(
        new Promise(() => undefined),
      );
      global.browser.storage.session.get.mockReturnValue(
        new Promise(() => undefined),
      );
      global.browser.runtime.getURL.mockReturnValue(url);
      global.browser.tabs.onUpdated.addListener.mockClear();
      jest.isolateModules(() => {
        require('../src/background');
      });
      const calls = global.browser.tabs.onUpdated.addListener.mock.calls;
      expect(calls).toHaveLength(1);
      calls.forEach((args: unknown[]) => {
        if (filtered) {
          expect(args[1]).toEqual({
            properties: ['discarded', 'status', 'url'],
          });
        } else {
          expect(args).toHaveLength(1);
        }
      });
    },
  );

  it('should hold listener work until the store was restored', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate'] });
    let release: (v: unknown) => void = () => undefined;
    global.browser.storage.local.get.mockReturnValue(
      new Promise((r) => {
        release = r;
      }),
    );
    global.browser.storage.session.get.mockResolvedValue({});
    global.browser.runtime.getURL.mockReturnValue('chrome-extension://abc/');
    global.browser.runtime.getManifest.mockReturnValue({
      name: 'CAD',
      version: '4',
    });
    global.browser.runtime.getPlatformInfo.mockResolvedValue({ os: 'win' });
    when(global.browser.tabs.query)
      .calledWith(expect.anything())
      .mockResolvedValue([] as never);
    jest.isolateModules(() => {
      require('../src/background');
    });
    const onRemoved =
      global.browser.tabs.onRemoved.addListener.mock.calls[0][0];
    onRemoved(1, { isWindowClosing: false, windowId: 1 });
    await flush();
    // Store restore has not finished, so the listener did nothing yet.
    expect(global.browser.alarms.create).not.toHaveBeenCalled();
    release({
      state: JSON.stringify(stateWith({ [SettingID.ACTIVE_MODE]: true })),
    });
    await flush();
    expect(global.browser.alarms.create).toHaveBeenCalledTimes(1);
  });

  describe('greylist cleanup at browser start', () => {
    const greyCookie = {
      domain: 'grey.com',
      name: 'sid',
      path: '/',
      secure: true,
      storeId: '0',
      value: 'v',
    };
    const start = async (
      settings: { [id: string]: Setting['value'] } = {},
      startupTabs: unknown[] = [],
    ) => {
      const { cookies } = global.browser;
      cookies.getAllCookieStores.mockResolvedValueOnce([{ id: '0' }]);
      cookies.getAll.mockResolvedValueOnce([greyCookie]);
      await loadBackground({
        sessionStarted: true,
        state: {
          ...stateWith({
            [SettingID.ACTIVE_MODE]: true,
            [SettingID.NOTIFY_AUTO]: false,
            ...settings,
          }),
          cache: { browserDetect: 'Chrome', platformOs: 'win' },
          lists: {
            default: [
              { expression: 'grey.com', listType: 'GREY', storeId: 'default' },
            ],
          },
        },
      });
      when(global.browser.tabs.query)
        .calledWith({ windowType: 'normal' })
        .mockResolvedValue(startupTabs as never);
      global.browser.runtime.onStartup.addListener.mock.calls.at(-1)[0]();
      await flush();
      cookies.getAllCookieStores.mockReset();
      cookies.getAll.mockReset();
      return cookies.remove.mock.calls.map(
        ([details]: [{ url: string }]) => details.url,
      );
    };

    it('should clean the cookies of greylisted sites', async () => {
      expect(await start()).toEqual(['https://grey.com/']);
    });

    it.each([
      ['automatic cleaning is off', { [SettingID.ACTIVE_MODE]: false }, []],
      ['its setting is off', { [SettingID.ENABLE_GREYLIST]: false }, []],
      [
        'Firefox offers to restore the session',
        {},
        [{ id: 1, url: 'about:sessionrestore' }],
      ],
    ])('should clean nothing when %s', async (_, settings, startupTabs) => {
      expect(await start(settings, startupTabs)).toEqual([]);
    });
  });

  describe('new browser session (no cadSessionStarted flag)', () => {
    it('should run the start-up work once, persist initial cache/state, and remember the session', async () => {
      await loadBackground({ sessionStarted: false });
      expect(titles().some((t: string) => t.includes('STARTING UP'))).toBe(
        true,
      );
      expect(titles().some((t: string) => t.includes('READY'))).toBe(true);
      expect(global.browser.contextMenus.removeAll).toHaveBeenCalledTimes(1);
      expect(global.browser.runtime.getPlatformInfo).toHaveBeenCalledTimes(1);
      expect(global.browser.storage.local.set).toHaveBeenCalledWith({
        state: expect.stringContaining('"browserDetect":"Chrome"'),
      });
      expect(global.browser.storage.session.set).toHaveBeenCalledWith({
        cadSessionStarted: true,
      });
    });

    it('should do the start-up work again after a wake-up when its state could not be saved', async () => {
      global.browser.storage.local.set.mockRejectedValue(new Error('full'));
      await loadBackground({ sessionStarted: false });
      global.browser.storage.local.set.mockReset();
      expect(global.browser.storage.session.set).not.toHaveBeenCalledWith({
        cadSessionStarted: true,
      });
    });

    it('should run icon, context menu, and container startup calls concurrently', async () => {
      let resolveIcon!: () => void;
      let resolveMenus!: () => void;
      let resolveContainers!: (v: unknown[]) => void;

      const { initialState } = require('../src/redux/State');
      const state = JSON.parse(JSON.stringify(initialState));
      state.settings[SettingID.CONTEXTUAL_IDENTITIES].value = true;

      global.browser.storage.local.get.mockResolvedValue({
        state: JSON.stringify(state),
      });
      global.browser.storage.session.get.mockResolvedValue({});
      global.browser.storage.session.set.mockResolvedValue(undefined);
      global.browser.runtime.getURL.mockReturnValue('moz-extension://abc/');
      global.browser.runtime.getManifest.mockReturnValue({
        name: 'CAD',
        version: '4.0.0',
      });
      global.browser.runtime.getBrowserInfo.mockResolvedValue({
        version: '128.0',
      });
      global.browser.runtime.getPlatformInfo.mockResolvedValue({
        arch: 'x86-64',
        os: 'linux',
      });
      when(global.browser.tabs.query)
        .calledWith(expect.anything())
        .mockResolvedValue([] as never);
      global.browser.action.setIcon.mockReturnValue(
        new Promise<void>((r) => {
          resolveIcon = r;
        }),
      );
      global.browser.contextMenus.removeAll.mockReturnValue(
        new Promise<void>((r) => {
          resolveMenus = r;
        }),
      );
      global.browser.contextualIdentities.query.mockReturnValue(
        new Promise<unknown[]>((r) => {
          resolveContainers = r;
        }),
      );

      jest.isolateModules(() => {
        require('../src/background');
      });
      await flush();

      // All three startup calls should be in flight before any of them resolves.
      expect(global.browser.action.setIcon).toHaveBeenCalledTimes(1);
      expect(global.browser.contextMenus.removeAll).toHaveBeenCalledTimes(1);
      expect(global.browser.contextualIdentities.query).toHaveBeenCalledTimes(
        1,
      );
      expect(titles().some((t: string) => t.includes('READY'))).toBe(false);

      resolveIcon();
      resolveMenus();
      resolveContainers([]);
      await flush();

      expect(titles().some((t: string) => t.includes('READY'))).toBe(true);
      expect(global.browser.storage.session.set).toHaveBeenCalledWith({
        cadSessionStarted: true,
      });
    });
  });

  describe('visited sites', () => {
    const stateWithCleanup = () => {
      const { initialState } = require('../src/redux/State');
      const state = JSON.parse(JSON.stringify(initialState));
      state.settings[SettingID.CLEANUP_LOCALSTORAGE].value = true;
      state.cache = { browserDetect: 'Chrome', platformOs: 'win' };
      return state;
    };
    const page = { id: 1, incognito: false, url: 'http://site.test:81/a' };

    it('should remember a page as soon as it loads, not once it has finished', async () => {
      await loadBackground({ sessionStarted: true, state: stateWithCleanup() });
      const onUpdated =
        global.browser.tabs.onUpdated.addListener.mock.calls.at(-1)[0];
      onUpdated(1, { status: 'loading' }, { ...page, status: 'loading' });
      await flush();
      expect(global.browser.storage.local.set).toHaveBeenCalledWith({
        visitedSites: { '0': { 'http://site.test:81': [] } },
      });
    });

    it('should remember the pages that are open when a session starts', async () => {
      await loadBackground({
        openTabs: [page],
        sessionStarted: false,
        state: stateWithCleanup(),
      });
      expect(global.browser.storage.local.set).toHaveBeenCalledWith({
        visitedSites: { '0': { 'http://site.test:81': [] } },
      });
    });
  });

  describe('cleanup log persistence', () => {
    beforeEach(() => {
      jest.useFakeTimers({ doNotFake: ['setImmediate'] });
    });
    afterEach(() => {
      jest.useRealTimers();
      global.browser.storage.local.set.mockReset();
    });

    // A log entry of about `size` characters.
    const logEntry = (dateTime: string, size = 10) => ({
      dateTime,
      recentlyCleaned: 1,
      siteDataCleaned: true,
      storeIds: { default: 'x'.repeat(size) },
    });
    const saved = () =>
      Object.assign(
        {},
        ...global.browser.storage.local.set.mock.calls.map(
          ([items]: [object]) => items,
        ),
      );
    const add = (store: AppStore, payload: unknown) =>
      store.dispatch({
        payload,
        type: ReduxConstants.ADD_ACTIVITY_LOG,
      } as never);

    it('should still save everything else when the log cannot be saved', async () => {
      const store = await loadBackground({ sessionStarted: true });
      global.browser.storage.local.set.mockImplementation(
        async (items: object) => {
          if ('activityLog' in items) throw new Error('QUOTA_BYTES exceeded');
        },
      );
      add(store, logEntry('now'));
      store.dispatch({
        payload: 5,
        type: ReduxConstants.INCREMENT_COOKIE_DELETED_COUNTER,
      });
      await jest.advanceTimersByTimeAsync(250);
      const state = JSON.parse(saved().state);
      expect(state.cookieDeletedCounterTotal).toBe(5);
      expect(state).not.toHaveProperty('activityLog');
    });

    it('should drop the oldest entries of a log that is too large', async () => {
      const store = await loadBackground({ sessionStarted: true });
      const size = 2 * 1024 * 1024;
      ['1', '2', '3'].forEach((date) => add(store, logEntry(date, size)));
      await jest.advanceTimersByTimeAsync(250);
      expect(
        saved().activityLog.map((l: { dateTime: string }) => l.dateTime),
      ).toEqual(['3', '2']);
    });

    it('should move the log out of a state saved by version 4.2.0', async () => {
      const log = [logEntry('old')];
      const store = await loadBackground({
        sessionStarted: false,
        state: { activityLog: log },
      });
      expect(store.getState().activityLog).toEqual(log);
      expect(saved().activityLog).toEqual(log);
      expect(JSON.parse(saved().state)).not.toHaveProperty('activityLog');
    });
  });

  describe('debounced state persistence', () => {
    beforeEach(() => {
      jest.useFakeTimers({ doNotFake: ['setImmediate'] });
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    it('should skip storage.local.set on no-op Redux dispatches', async () => {
      const store = await loadBackground({ sessionStarted: false });
      global.browser.storage.local.set.mockClear();

      // Counters are already 0, so resetting them leaves the root state unchanged.
      store.dispatch({ type: ReduxConstants.RESET_COOKIE_DELETED_COUNTER });
      await jest.advanceTimersByTimeAsync(500);
      expect(global.browser.storage.local.set).not.toHaveBeenCalled();

      // A real state change still persists once after the debounce window.
      store.dispatch({
        payload: 1,
        type: ReduxConstants.INCREMENT_COOKIE_DELETED_COUNTER,
      });
      await jest.advanceTimersByTimeAsync(250);
      expect(global.browser.storage.local.set).toHaveBeenCalledTimes(1);

      // Subsequent no-op dispatch after the save is also skipped.
      global.browser.storage.local.set.mockClear();
      store.dispatch({
        payload: {
          dateTime: 'now',
          recentlyCleaned: 0,
          siteDataCleaned: false,
          storeIds: {},
        },
        type: ReduxConstants.ADD_ACTIVITY_LOG,
      });
      await jest.advanceTimersByTimeAsync(500);
      expect(global.browser.storage.local.set).not.toHaveBeenCalled();
    });

    it('should skip storage.local.set on no-op dispatches after a wake-up', async () => {
      const store = await loadBackground({ sessionStarted: true });
      global.browser.storage.local.set.mockClear();

      store.dispatch({ type: ReduxConstants.RESET_COOKIE_DELETED_COUNTER });
      await jest.advanceTimersByTimeAsync(500);
      expect(global.browser.storage.local.set).not.toHaveBeenCalled();
    });
  });

  describe('wake-up (session already started)', () => {
    it('should not repeat start-up work: no counter reset, no menu rebuild', async () => {
      await loadBackground({ sessionStarted: true });
      expect(titles()).toEqual([]);
      expect(global.browser.contextMenus.removeAll).not.toHaveBeenCalled();
      expect(global.browser.runtime.getPlatformInfo).not.toHaveBeenCalled();
      expect(global.browser.storage.session.set).not.toHaveBeenCalledWith({
        cadSessionStarted: true,
      });
    });

    it('should run a cleanup that came due while the background was suspended', async () => {
      const { initialState } = require('../src/redux/State');
      const state = JSON.parse(JSON.stringify(initialState));
      state.settings[SettingID.ACTIVE_MODE].value = true;
      await loadBackground({
        pendingCleanupAt: Date.now() - 1000,
        sessionStarted: true,
        state,
      });
      expect(global.browser.storage.session.remove).toHaveBeenCalledWith(
        'pendingCleanupAt',
      );
      expect(global.browser.alarms.clear).toHaveBeenCalledWith(
        'activeModeAlarm',
      );
    });

    it('should serve the popup while an overdue cleanup is slow, and after it fails', async () => {
      const { initialState } = require('../src/redux/State');
      const state = JSON.parse(JSON.stringify(initialState));
      state.settings[SettingID.ACTIVE_MODE].value = true;
      let fail: (e: Error) => void = () => undefined;
      global.browser.cookies.getAllCookieStores.mockReturnValueOnce(
        new Promise((_, reject) => {
          fail = reject;
        }),
      );
      await loadBackground({
        pendingCleanupAt: Date.now() - 1000,
        sessionStarted: true,
        state,
      });
      const connect = async () => {
        const port = {
          name: 'cad-store',
          onDisconnect: { addListener: jest.fn() },
          onMessage: { addListener: jest.fn() },
          postMessage: jest.fn(),
        };
        global.browser.runtime.onConnect.addListener.mock.calls.at(-1)[0](port);
        await flush();
        return port.postMessage;
      };
      expect(await connect()).toHaveBeenCalledTimes(1);
      fail(new Error('test'));
      await flush();
      expect(await connect()).toHaveBeenCalledTimes(1);
    });
  });
});
