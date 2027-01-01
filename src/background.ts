// SPDX-License-Identifier: MIT
import { BRIDGE_PORT, createBridge } from './bridge';
import { isChrome } from './services/browser';
import {
  onContainerChanged,
  onContainerRemoved,
  updateContainers,
} from './services/containers';
import { updateGlobalIcon, updateIcon } from './services/icon';
import { debugLog, logFailure } from './services/log';
import { onMenuClicked, updateMenus } from './services/menus';
import { loadState, saveNow, saveSoon } from './services/persistence';
import { cleanUp, onAlarm, resumeCleanup } from './services/scheduler';
import { getSession, setSession } from './services/session';
import { watchSettings } from './services/settingsEffects';
import {
  onCookieChanged,
  onTabRemoved,
  onTabUpdated,
  restoreTabs,
} from './services/tabs';
import { rememberOpenTabs, restoreVisitedSites } from './services/visitedSites';
import { initStore, type Store, store } from './store';
import type { Command } from './types';

/*
 * The background (a service worker in Chrome, an event page in Firefox) can be
 * suspended at any time and is woken by any event, so
 *  - every listener is registered at once, at the top level, and waits for `ready`
 *    before it does anything;
 *  - what must survive is not kept only in memory (see session.ts);
 *  - the work at the start of a browser session runs only without the
 *    `cadSessionStarted` flag.
 */

const setTitle = (status: string): Promise<void> => {
  const { name, version } = browser.runtime.getManifest();
  return browser.action.setTitle({
    title: `${name} ${version} [${status}] (0)`,
  });
};

const startSession = async (): Promise<void> => {
  await setTitle('STARTING UP...');
  const { os } = await browser.runtime.getPlatformInfo();
  store.dispatch({ os, type: 'sessionStarted' });
  await Promise.all([
    updateGlobalIcon(store.getState()),
    updateMenus(),
    updateContainers(),
  ]);
  await setTitle('READY');
  await updateIcon(store.getState());
  // If the state cannot be saved, the next wake-up starts the session again.
  if (await saveNow()) await setSession({ cadSessionStarted: true });
};

const initialize = async (): Promise<Store> => {
  const [state, isSessionStarted] = await Promise.all([
    loadState(),
    getSession('cadSessionStarted'),
    restoreTabs(),
    restoreVisitedSites(),
  ]);
  initStore(state);
  if (!isSessionStarted) await startSession();
  watchSettings();
  store.subscribe(saveSoon);
  // A cleanup may have come due meanwhile. Nothing waits for it: the popup and every
  // listener would have to, and would break if it failed.
  logFailure(resumeCleanup(), 'Could not resume a cleanup');
  // For pages that were open before, such as during an update.
  if (!isSessionStarted)
    logFailure(
      rememberOpenTabs(store.getState()),
      'Could not remember the open tabs',
    );
  debugLog(state, 'Background started', () => ({ isSessionStarted }));
  return store;
};

const ready = initialize();
logFailure(ready, 'Could not start');

/** A listener that runs once the store has been restored. */
const gated =
  <Args extends unknown[]>(listener: (...args: Args) => Promise<void> | void) =>
  (...args: Args): void =>
    logFailure(
      ready.then(() => listener(...args)),
      'A listener failed',
    );

const onStartup = async (): Promise<void> => {
  const { settings } = store.getState();
  if (!settings.activeMode || !settings.enableGreyListCleanup) return;
  // Firefox offers to restore the last session, which needs its cookies.
  const tabs = await browser.tabs.query({ windowType: 'normal' });
  if (tabs.some(({ url }) => url === 'about:sessionrestore')) return;
  await cleanUp({
    greyCleanup: true,
    ignoreOpenTabs: settings.cleanCookiesFromOpenTabsOnStartup,
  });
};

const onInstalled = async ({ reason }: { reason: string }): Promise<void> => {
  const { settings } = store.getState();
  if (
    reason === 'install' ||
    (reason === 'update' && settings.enableNewVersionPopup)
  )
    await browser.runtime.openOptionsPage();
};

const runCommand = (command: Command): Promise<void> | void =>
  command.type === 'cleanUp'
    ? cleanUp(command.options)
    : store.dispatch(command);

const shareState = createBridge(ready, runCommand);
browser.runtime.onConnect.addListener((port) => {
  if (port.name === BRIDGE_PORT) shareState(port);
});
browser.runtime.onStartup.addListener(gated(onStartup));
browser.runtime.onInstalled.addListener(gated(onInstalled));
// With a filter, a new title or icon does not wake Firefox's event page. Chrome
// throws on one.
if (isChrome()) browser.tabs.onUpdated.addListener(gated(onTabUpdated));
else
  browser.tabs.onUpdated.addListener(gated(onTabUpdated), {
    properties: ['discarded', 'status', 'url'],
  });
browser.tabs.onRemoved.addListener(gated(onTabRemoved));
browser.cookies.onChanged.addListener(gated(onCookieChanged));
browser.alarms.onAlarm.addListener(gated(onAlarm));

// Firefox for Android has no context menus, and Chrome has no containers.
const { contextMenus, contextualIdentities } = browser as Partial<
  typeof browser
>;
contextMenus?.onClicked.addListener(gated(onMenuClicked));
contextualIdentities?.onCreated.addListener(gated(onContainerChanged));
contextualIdentities?.onUpdated.addListener(gated(onContainerChanged));
contextualIdentities?.onRemoved.addListener(gated(onContainerRemoved));
