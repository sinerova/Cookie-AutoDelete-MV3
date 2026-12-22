/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import { cookieCleanup, validateSettings } from './redux/Actions';
import createStore, { actions } from './redux/Store';
import { sanitizeState } from './redux/Migrate';
import { createBridgeServer } from './redux/StoreBridge';
import {
  checkIfProtected,
  setGlobalIcon,
} from './services/BrowserActionService';
import CleanupScheduler from './services/CleanupScheduler';
import ContextMenuEvents from './services/ContextMenuEvents';
import ContextualIdentitiesEvents from './services/ContextualIdentitiesEvents';
import CookieEvents from './services/CookieEvents';
import { cadLog, detectBrowser, getSetting } from './services/Libs';
import {
  notifyPopups,
  onPopupConnect,
  POPUP_PORT_PREFIX,
} from './services/PopupPortService';
import { getSession, setSession } from './services/SessionState';
import SettingService from './services/SettingService';
import StoreUser, { type AppStore } from './services/StoreUser';
import TabEvents from './services/TabEvents';
import {
  rememberOpenTabs,
  rememberSite,
  restoreVisitedSites,
} from './services/VisitedSites';
import { browserName, SettingID } from './typings/Enums';
import { ReduxConstants } from './typings/ReduxConstants';

/**
 * Manifest V3 lifecycle: the background (service worker / event page) can be
 * suspended at any time and woken by any event, so
 *  - every listener below is registered synchronously, at the top level, and
 *    waits for `ready` (the restored store) before it does anything;
 *  - nothing that must survive a wake-up is kept only in memory (see
 *    SessionState.ts), and the once-per-browser-session work runs only when
 *    the `cadSessionStarted` flag in storage.session is missing.
 */

// Set once the store has been restored; only used by code that runs after `ready`.
let appStore: AppStore;

// Delay saving to disk briefly to coalesce bursts of actions without losing writes on MV3 suspension.
const SAVE_DEBOUNCE_MS = 250;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let lastSavedState: State | undefined;
let lastSavedLog: State['activityLog'] | undefined;

// The cleanup log holds whole cookies, so it can take megabytes, and Chrome gives
// an extension 10 MB. Keep room for everything else.
const MAX_LOG_SIZE = 5 * 1024 * 1024;
/** The newest entries that fit. The log is ordered newest first. */
const trimLog = (log: State['activityLog']): State['activityLog'] => {
  let size = 0;
  const end = log.findIndex((entry) => {
    size += JSON.stringify(entry).length;
    return size > MAX_LOG_SIZE;
  });
  return end === -1 ? log : log.slice(0, end);
};

const save = async (items: { [key: string]: unknown }): Promise<boolean> => {
  try {
    await browser.storage.local.set(items);
    return true;
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error('Cookie AutoDelete failed to save state', e);
    return false;
  }
};

const persistStateNow = async (store: AppStore = appStore): Promise<void> => {
  if (saveTimer !== undefined) {
    clearTimeout(saveTimer);
    saveTimer = undefined;
  }
  const state = store.getState();
  if (state === lastSavedState) return;
  const { activityLog, ...rest } = state;
  if (!(await save({ state: JSON.stringify(rest) }))) return;
  lastSavedState = state;
  // On its own, so a log that cannot be saved never costs settings or expressions.
  if (
    activityLog !== lastSavedLog &&
    (await save({ activityLog: trimLog(activityLog) }))
  ) {
    lastSavedLog = activityLog;
  }
};
const saveToStorage = () => {
  if (saveTimer !== undefined || appStore.getState() === lastSavedState) return;
  saveTimer = setTimeout(() => {
    saveTimer = undefined;
    void persistStateNow();
  }, SAVE_DEBOUNCE_MS);
};

const parseState = (raw: unknown): Partial<State> => {
  try {
    return typeof raw === 'string' ? sanitizeState(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
};

/** The part of start-up that must finish before the store is subscribed. */
const startSessionCache = async (store: AppStore) => {
  const mf = browser.runtime.getManifest();
  browser.action.setTitle({
    title: `${mf.name} ${mf.version} [STARTING UP...] (0)`,
  });
  store.dispatch({ type: ReduxConstants.ON_STARTUP });
  const cacheEntries: Record<string, unknown> = {
    browserDetect: detectBrowser(),
  };
  const [browserInfo, platformInfo] = await Promise.all([
    detectBrowser() === browserName.Firefox
      ? browser.runtime.getBrowserInfo()
      : undefined,
    browser.runtime.getPlatformInfo(),
  ]);
  // Store the FF version in cache
  if (browserInfo) {
    cacheEntries.browserVersion = Number.parseInt(browserInfo.version, 10);
    cacheEntries.browserInfo = browserInfo;
  }
  // Store platform in cache
  cacheEntries.platformInfo = platformInfo;
  cacheEntries.platformOs = platformInfo.os;
  store.dispatch({
    payload: cacheEntries,
    type: ReduxConstants.ADD_CACHE,
  });
};

const startSessionUI = async (store: AppStore) => {
  const mf = browser.runtime.getManifest();
  store.dispatch(validateSettings());
  // Icon, menus, and container names are rebuilt once per session, never per wake-up.
  await Promise.all([
    setGlobalIcon(
      getSetting(store.getState(), SettingID.ACTIVE_MODE) as boolean,
    ),
    ContextMenuEvents.menuRebuild(),
    ContextualIdentitiesEvents.init(),
  ]);
  browser.action.setTitle({
    title: `${mf.name} ${mf.version} [READY] (0)`,
  });
  await checkIfProtected(store.getState());
};

const initialize = async (): Promise<AppStore> => {
  const [{ activityLog, state: rawState }, sessionStarted] = await Promise.all([
    browser.storage.local.get(['activityLog', 'state']),
    getSession('cadSessionStarted'),
    // These do not need the store.
    TabEvents.restore(),
    restoreVisitedSites(),
  ]);
  const savedLog = activityLog as State['activityLog'] | undefined;
  // Up to version 4.2.0 the log was saved inside the state.
  const store = createStore({
    ...parseState(rawState),
    ...(savedLog && { activityLog: savedLog }),
  });
  const isNewSession = !sessionStarted;

  if (isNewSession) {
    await startSessionCache(store);
  } else {
    lastSavedState = store.getState();
    lastSavedLog = savedLog;
  }

  // This is important to initialize the Store for all classes that extend from this
  appStore = store;
  StoreUser.init(store);
  SettingService.init();
  store.subscribe(SettingService.onSettingsChange);
  store.subscribe(saveToStorage);

  if (isNewSession) {
    await startSessionUI(store);
    // Persist the start-up state (ON_STARTUP counter reset + cache) before marking
    // the session started, so a wake-up after suspension never reloads empty/stale state.
    await persistStateNow(store);
    await setSession({ cadSessionStarted: true });
    // Pages that were open before, such as during an update.
    void rememberOpenTabs(store.getState());
  }
  // A cleanup may have come due while the background was suspended. Not awaited:
  // the popup and every listener would wait for it, and break if it failed.
  CleanupScheduler.resume().catch((e) => {
    // eslint-disable-next-line no-console
    console.error('Cookie AutoDelete failed to resume a cleanup', e);
  });

  cadLog(
    {
      msg: `background.initialize has been executed (new session: ${isNewSession})`,
      type: 'info',
    },
    getSetting(store.getState(), SettingID.DEBUG_MODE) as boolean,
  );
  return store;
};

const ready: Promise<AppStore> = initialize();
ready.catch((e) => {
  // eslint-disable-next-line no-console
  console.error('Cookie AutoDelete failed to start', e);
});

/** Wraps a listener so it runs only after the store has been restored. */
const gated =
  <A extends unknown[]>(fn: (...args: A) => unknown) =>
  (...args: A): void => {
    ready
      .then(() => fn(...args))
      .catch((e) => {
        // eslint-disable-next-line no-console
        console.error('Cookie AutoDelete listener failed', e);
      });
  };

const greyCleanup = async (): Promise<void> => {
  if (getSetting(appStore.getState(), SettingID.ACTIVE_MODE)) {
    cadLog(
      {
        msg: `background.greyCleanup:  dispatching browser restart greyCleanup.`,
      },
      getSetting(appStore.getState(), SettingID.DEBUG_MODE) as boolean,
    );
    await appStore.dispatch(
      cookieCleanup({
        greyCleanup: true,
        ignoreOpenTabs: getSetting(
          appStore.getState(),
          SettingID.CLEAN_OPEN_TABS_STARTUP,
        ),
      }),
    );
  }
};

const onBrowserStartup = async () => {
  const state = appStore.getState();
  const debug = getSetting(state, SettingID.DEBUG_MODE) === true;
  if (getSetting(state, SettingID.ACTIVE_MODE) === true) {
    if (getSetting(state, SettingID.ENABLE_GREYLIST) === true) {
      let isFFSessionRestore = false;
      const startupTabs = await browser.tabs.query({ windowType: 'normal' });
      startupTabs.forEach((tab) => {
        if (tab.url === 'about:sessionrestore') isFFSessionRestore = true;
      });
      if (!isFFSessionRestore) {
        await greyCleanup();
      } else {
        cadLog(
          {
            msg: 'Found a tab with [ about:sessionrestore ] in Firefox. Skipping Grey startup cleanup this time.',
            type: 'info',
          },
          debug,
        );
      }
    } else {
      cadLog(
        {
          msg: 'GreyList Cleanup setting is disabled.  Not cleaning cookies on startup.',
          type: 'info',
        },
        debug,
      );
    }
  }
  await checkIfProtected(appStore.getState());
};

const onInstalled = async (details: browser.runtime._OnInstalledDetails) => {
  await checkIfProtected(appStore.getState());
  switch (details.reason) {
    case 'install':
      await browser.runtime.openOptionsPage();
      break;
    case 'update':
      // Validate Settings to get new settings (if any).
      appStore.dispatch(validateSettings());
      if (getSetting(appStore.getState(), SettingID.ENABLE_NEW_POPUP)) {
        await browser.runtime.openOptionsPage();
      }
      break;
    default:
      break;
  }
};

const onBridgeConnect = createBridgeServer(ready, actions);

// ---- Listeners: all registered synchronously, in the same turn as the script.
browser.runtime.onConnect.addListener((port) => {
  if (port.name.startsWith(POPUP_PORT_PREFIX)) {
    onPopupConnect(port);
  } else {
    onBridgeConnect(port);
  }
});
browser.runtime.onStartup.addListener(gated(onBrowserStartup));
browser.runtime.onInstalled.addListener(gated(onInstalled));

// Only these properties matter here. Firefox can filter on them, so a title or favicon
// change does not wake a suspended event page. Chrome has no filter and throws on one,
// so the listener applies the same filter itself.
const TAB_UPDATE_PROPERTIES = ['discarded', 'status', 'url'] as const;
const handleTabUpdated = (
  tabId: number,
  changeInfo: browser.tabs.TabChangeInfo,
  tab: browser.tabs.Tab,
) => {
  if (TAB_UPDATE_PROPERTIES.every((p) => changeInfo[p] === undefined)) return;
  void rememberSite(appStore.getState(), tab);
  TabEvents.onDomainChange(tabId, changeInfo, tab);
  TabEvents.onTabDiscarded(tabId, changeInfo, tab);
  TabEvents.onTabUpdate(tabId, changeInfo, tab);
};
if (detectBrowser() === browserName.Firefox) {
  browser.tabs.onUpdated.addListener(gated(handleTabUpdated), {
    properties: [...TAB_UPDATE_PROPERTIES],
  });
} else {
  browser.tabs.onUpdated.addListener(gated(handleTabUpdated));
}
browser.tabs.onRemoved.addListener(
  gated(
    (
      tabId: number,
      removeInfo: { windowId: number; isWindowClosing: boolean },
    ) => {
      TabEvents.onDomainChangeRemove(tabId, removeInfo);
      return TabEvents.cleanFromTabEvents();
    },
  ),
);

// This should update the cookie badge count (and open popups) when cookies change.
browser.cookies.onChanged.addListener(
  gated((changeInfo: Parameters<typeof CookieEvents.onCookieChanged>[0]) => {
    notifyPopups(changeInfo);
    return CookieEvents.onCookieChanged(changeInfo);
  }),
);

browser.alarms.onAlarm.addListener(gated(CleanupScheduler.onAlarm));

// Not available on every platform (e.g. Firefox Android has no context menus
// and Chrome has no containers).
browser.contextMenus?.onClicked.addListener(
  gated(async (info: browser.menus.OnClickData, tab?: browser.tabs.Tab) => {
    const clickedTab =
      tab ??
      (await browser.tabs.query({ active: true, currentWindow: true }))[0];
    if (clickedTab)
      await ContextMenuEvents.onContextMenuClicked(info, clickedTab);
  }),
);
browser.contextualIdentities?.onCreated.addListener(
  gated(ContextualIdentitiesEvents.onContainerCreated),
);
browser.contextualIdentities?.onRemoved.addListener(
  gated(ContextualIdentitiesEvents.onContainerRemoved),
);
browser.contextualIdentities?.onUpdated.addListener(
  gated(ContextualIdentitiesEvents.onContainerUpdated),
);
