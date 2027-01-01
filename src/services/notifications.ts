// SPDX-License-Identifier: MIT
import { t } from '../i18n';
import type { State } from '../types';

/**
 * The timer only lives as long as the background does. A notification that
 * outlives it stays until the user dismisses it.
 */
const show = (
  state: Pick<State, 'settings'>,
  icon: string,
  title: string,
  message: string,
): void => {
  const id = `CAD-${crypto.randomUUID()}`;
  const iconUrl = browser.runtime.getURL(`icons/${icon}.png`);
  void browser.notifications.create(id, {
    iconUrl,
    message,
    title,
    type: 'basic',
  });
  setTimeout(
    () => void browser.notifications.clear(id),
    state.settings.notificationOnScreen * 1000,
  );
};

export const notify = (
  state: Pick<State, 'settings'>,
  message: string,
  title = t('manualActionNotification'),
): void => {
  const { version } = browser.runtime.getManifest();
  show(state, 'icon_48', `CAD ${version} - ${title}`, message);
};

export const notifyError = (
  state: Pick<State, 'settings'>,
  error: unknown,
): void => {
  const message = error instanceof Error ? error.message : String(error);
  show(state, 'icon_48_red', t('errorText'), message);
};
