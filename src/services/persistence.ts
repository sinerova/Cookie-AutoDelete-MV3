// SPDX-License-Identifier: MIT
import { readState, toSavedState } from '../savedState';
import { store } from '../store';
import type { ActivityLog, State } from '../types';
import { logError } from './log';

// Coalesces bursts of changes without losing them when the background is suspended.
const SAVE_DELAY_MS = 250;
// The log holds whole cookies, so it can take megabytes, and Chrome gives an
// extension 10 MB. Keep room for everything else.
const MAX_LOG_SIZE = 5 * 1024 * 1024;

let timer: ReturnType<typeof setTimeout> | undefined;
let saving = Promise.resolve(true);
let savedState: string | undefined;
let savedLog: State['activityLog'] | undefined;

/** The newest entries that fit. The log is ordered newest first. */
const trimLog = (log: readonly ActivityLog[]): readonly ActivityLog[] => {
  let size = 0;
  const end = log.findIndex((entry) => {
    size += JSON.stringify(entry).length;
    return size > MAX_LOG_SIZE;
  });
  return end === -1 ? log : log.slice(0, end);
};

const save = async (items: Record<string, unknown>): Promise<boolean> => {
  try {
    await browser.storage.local.set(items);
    return true;
  } catch (e) {
    logError('Could not save the state', e);
    return false;
  }
};

const saveAll = async (): Promise<boolean> => {
  const { activityLog } = store.getState();
  const state = toSavedState(store.getState());
  if (state !== savedState) {
    if (!(await save({ state }))) return false;
    savedState = state;
  }
  // On its own, so a log that cannot be saved never costs settings or expressions.
  if (
    activityLog !== savedLog &&
    (await save({ activityLog: trimLog(activityLog) }))
  )
    savedLog = activityLog;
  return true;
};

/**
 * Returns whether everything but the log is saved. One save waits for another, so a
 * slow write never puts an older state over a newer one.
 */
export const saveNow = (): Promise<boolean> => {
  clearTimeout(timer);
  timer = undefined;
  saving = saving.then(saveAll);
  return saving;
};

export const saveSoon = (): void => {
  timer ??= setTimeout(() => void saveNow(), SAVE_DELAY_MS);
};

export const loadState = async (): Promise<State> => {
  const { activityLog, state } = await browser.storage.local.get([
    'activityLog',
    'state',
  ]);
  const loaded = readState(state, activityLog);
  savedState = typeof state === 'string' ? state : undefined;
  // Up to version 4.2.0 it was part of the state: then it is still to be saved.
  const isSaved = activityLog !== undefined || loaded.activityLog.length === 0;
  savedLog = isSaved ? loaded.activityLog : undefined;
  return loaded;
};
