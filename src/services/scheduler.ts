// SPDX-License-Identifier: MIT
import { t } from '../i18n';
import { store } from '../store';
import type { CleanupOptions } from '../types';
import { runCleanup } from './cleanup';
import { notify } from './notifications';
import { getSession, removeSession, setSession } from './session';

export const CLEANUP_ALARM = 'activeModeAlarm';

/** Cleans now, and logs and reports the result. */
export const cleanUp = async (options: CleanupOptions): Promise<void> => {
  const { log, sites } = await runCleanup(store.getState(), options);
  store.dispatch({ log, type: 'cleanedUp' });
  const state = store.getState();
  if (!state.settings.showNotificationAfterCleanup) return;
  const siteData = new Set(Object.values(log.browsingDataCleanup).flat());
  if (sites.length > 0) {
    const hosts = Object.values(log.storeIds)
      .flat()
      .map(({ cookie }) => cookie.hostname);
    const text = t(
      'notificationContent',
      String(log.recentlyCleaned),
      String(new Set([...hosts, ...siteData]).size),
      sites.slice(0, 5).join(', '),
    );
    notify(state, `${text} ...`, t('notificationTitle'));
  }
  if (log.siteDataCleaned) {
    const domains = [...siteData].join(', ');
    notify(
      state,
      t('activityLogSiteDataDomainsText', t('siteDataText'), domains),
      t('notificationTitleSiteData'),
    );
  }
};

/*
 * The delayed automatic cleanup. The first request starts the delay, and further
 * ones do not extend it. The due time is in storage.session, with an alarm as the
 * fallback, so the cleanup also happens if the background is suspended meanwhile. A
 * timer is exact for the usual short delays.
 */
let timer: ReturnType<typeof setTimeout> | undefined;
// Changes with every cancel(), so that a schedule() in progress can tell.
let generation = 0;
let isScheduling = false;
let isRunning = false;
// Another cleanup came due while one was running.
let isMissed = false;

const disarm = (): void => {
  clearTimeout(timer);
  timer = undefined;
};

const isPending = async (): Promise<boolean> =>
  timer !== undefined || (await getSession('pendingCleanupAt')) !== undefined;

const forget = async (): Promise<void> => {
  await removeSession('pendingCleanupAt');
  await browser.alarms.clear(CLEANUP_ALARM);
};

/** Runs the cleanup that is due. The timer, the alarm and the start-up all call it. */
const runPending = async (): Promise<void> => {
  if (isRunning) {
    isMissed = true;
    return;
  }
  isRunning = true;
  try {
    disarm();
    // Whichever of the timer and the alarm comes second finds nothing.
    if (!(await isPending())) return;
    await forget();
    if (store.getState().settings.activeMode)
      await cleanUp({ greyCleanup: false, ignoreOpenTabs: false });
  } finally {
    isRunning = false;
    if (isMissed) {
      isMissed = false;
      // Not at once: a cleanup that was requested meanwhile has its own delay.
      await resumeCleanup();
    }
  }
};

const arm = (delay: number): void => {
  disarm();
  timer = setTimeout(() => void runPending(), delay);
};

/** Drops a pending cleanup, e.g. when automatic cleaning is turned off. */
export const cancelCleanup = async (): Promise<void> => {
  generation += 1;
  disarm();
  await forget();
};

/** Cleans after the delay of the settings, if automatic cleaning is on. */
export const scheduleCleanup = async (): Promise<void> => {
  const { activeMode, delayBeforeClean } = store.getState().settings;
  if (!activeMode || isScheduling) return;
  isScheduling = true;
  const current = generation;
  const isCancelled = () => generation !== current;
  try {
    if ((await isPending()) || isCancelled()) return;
    const delay = delayBeforeClean * 1000;
    const when = Date.now() + delay;
    await setSession({ pendingCleanupAt: when });
    await browser.alarms.create(CLEANUP_ALARM, { when });
    // A cancel during these two wins: undo them.
    if (isCancelled()) await cancelCleanup();
    else arm(delay);
  } finally {
    isScheduling = false;
  }
};

/** After a wake-up or an alarm: runs an overdue cleanup, or waits for the rest of the delay. */
export const resumeCleanup = async (): Promise<void> => {
  const when = await getSession('pendingCleanupAt');
  if (when === undefined) return;
  const remaining = when - Date.now();
  if (remaining <= 0) await runPending();
  // The clock may have been set back.
  else
    arm(Math.min(remaining, store.getState().settings.delayBeforeClean * 1000));
};

export const onAlarm = async ({
  name,
}: browser.alarms.Alarm): Promise<void> => {
  // It may be a late one, and another cleanup scheduled since.
  if (name === CLEANUP_ALARM) await resumeCleanup();
};
