// SPDX-License-Identifier: MIT
import { store } from '../store';

interface ContainerChange {
  contextualIdentity: browser.contextualIdentities.ContextualIdentity;
}

/** Loads the names of the containers, or drops them when support for them is off. */
export const updateContainers = async (): Promise<void> => {
  const names: Record<string, string> = {};
  if (store.getState().settings.contextualIdentities) {
    Object.assign(names, {
      default: 'Default',
      'firefox-default': 'Default',
      'firefox-private': 'Private',
    });
    const identities = await browser.contextualIdentities.query({});
    for (const { cookieStoreId, name } of identities)
      names[cookieStoreId] = name;
  }
  store.dispatch({ names, type: 'containersChanged' });
};

/** Listens to the creation and the update of containers. */
export const onContainerChanged = async ({
  contextualIdentity: { cookieStoreId, name },
}: ContainerChange): Promise<void> => {
  // Most updates only change the color or the icon.
  if (store.getState().containerNames[cookieStoreId] !== name)
    await updateContainers();
};

export const onContainerRemoved = async ({
  contextualIdentity: { cookieStoreId },
}: ContainerChange): Promise<void> => {
  const { settings } = store.getState();
  if (!settings.contextualIdentities) return;
  if (settings.contextualIdentitiesAutoRemove)
    store.dispatch({ storeId: cookieStoreId, type: 'removeList' });
  await updateContainers();
};
