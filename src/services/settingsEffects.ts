// SPDX-License-Identifier: MIT
import { store } from '../store';
import type { State } from '../types';
import { updateContainers } from './containers';
import { showCookieCount, updateGlobalIcon, updateIcon } from './icon';
import { logError } from './log';
import { updateMenus } from './menus';
import { cancelCleanup } from './scheduler';
import { enabledSiteDataTypes, removeSiteData } from './siteData';
import { rememberOpenTabs } from './visitedSites';

const applyChanges = async (previous: State, state: State): Promise<void> => {
  const { settings } = state;
  const isChanged = (name: keyof typeof settings) =>
    settings[name] !== previous.settings[name];

  if (isChanged('contextualIdentities')) await updateContainers();

  // What is there now may be from sites that will not be visited again.
  const before = enabledSiteDataTypes(previous);
  const added = enabledSiteDataTypes(state).filter((t) => !before.includes(t));
  if (settings.siteDataEmptyOnEnable) {
    for (const type of added) await removeSiteData(state, type, { since: 0 });
  }
  if (isChanged('activeMode')) {
    if (!settings.activeMode) await cancelCleanup();
    await updateGlobalIcon(state);
  }
  if (isChanged('activeMode') || isChanged('contextMenus')) await updateMenus();

  // Counts that are already shown would stay until their tab navigates.
  if (isChanged('showNumOfCookiesInIcon') && !settings.showNumOfCookiesInIcon) {
    const tabs = await browser.tabs.query({});
    await Promise.all(tabs.map((tab) => showCookieCount(state, tab, 0)));
  }
  // What is cleaned may have changed, also for the pages that are open.
  await rememberOpenTabs(store.getState());
};

let queue: Promise<void> = Promise.resolve();

/** Acts on changes of the settings and the lists, one after the other. */
export const watchSettings = (): void => {
  let last = store.getState();
  store.subscribe(() => {
    const previous = last;
    const state = store.getState();
    last = state;
    const isSame = state.settings === previous.settings;
    // Most changes, such as those of the counters and the log, touch neither.
    if (isSame && state.lists === previous.lists) return;
    queue = queue
      .then(async () => {
        if (!isSame) await applyChanges(previous, state);
        await updateIcon(store.getState());
      })
      .catch((e: unknown) =>
        logError('Could not apply a change of the settings', e),
      );
  });
};
