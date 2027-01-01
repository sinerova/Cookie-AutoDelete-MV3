// SPDX-License-Identifier: MIT
import { toOwnListId } from './services/lists';
import { SITE_DATA_TYPES } from './services/siteData';
import { normalizeSettings, toStoredSettings } from './settings';
import type {
  ActivityLog,
  Expression,
  ExpressionDraft,
  Lists,
  State,
} from './types';

// Storage and exported files keep the form that every version since 3.x reads, so
// people can go back to an older version.

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Reads a saved or imported expression. Leaves out what older versions had: the
 * `cleanLocalStorage` flag, the plugin data type, and spaces around the expression,
 * with which an IP range matches nothing.
 */
export const readExpression = (
  raw: unknown,
  storeId: string,
): ExpressionDraft | undefined => {
  if (!isRecord(raw) || typeof raw.expression !== 'string') return undefined;
  const { cleanAllCookies, cleanSiteData, cookieNames } = raw;
  return {
    expression: raw.expression.trim(),
    listType: raw.listType === 'GREY' ? 'GREY' : 'WHITE',
    storeId:
      typeof raw.storeId === 'string' && raw.storeId !== ''
        ? raw.storeId
        : storeId,
    ...(typeof cleanAllCookies === 'boolean' && { cleanAllCookies }),
    ...(Array.isArray(cleanSiteData) && {
      cleanSiteData: SITE_DATA_TYPES.filter((t) => cleanSiteData.includes(t)),
    }),
    ...(Array.isArray(cookieNames) && {
      cookieNames: cookieNames.filter((name) => typeof name === 'string'),
    }),
  };
};

const readList = (storeId: string, raw: unknown): Expression[] =>
  (Array.isArray(raw) ? raw : []).flatMap((saved: unknown) => {
    const draft = readExpression(saved, storeId);
    if (!draft) return [];
    const id = isRecord(saved) && typeof saved.id === 'string' ? saved.id : '';
    return [{ ...draft, id: id || crypto.randomUUID(), storeId }];
  });

/**
 * Saved or imported lists with their ids. One for the private windows of another
 * browser is for those of this browser, unless they have a list of their own.
 */
export const getSavedLists = (
  raw: Record<string, unknown>,
): [storeId: string, list: unknown][] =>
  Object.entries(raw).flatMap(([savedId, list]) => {
    const id = toOwnListId(savedId);
    return id !== savedId && id in raw ? [] : [[id, list]];
  });

const readLists = (raw: Record<string, unknown>): Lists =>
  Object.fromEntries(
    getSavedLists(raw)
      .map(([id, list]) => [id, readList(id, list)] as const)
      .filter(([, list]) => list.length > 0),
  );

const isLogEntry = (entry: unknown): entry is ActivityLog =>
  isRecord(entry) && isRecord(entry.storeIds);

const readCount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

/** The state from what is in storage.local, whatever version wrote it. */
export const readState = (json: unknown, savedLog: unknown): State => {
  let saved: unknown;
  try {
    saved = typeof json === 'string' ? JSON.parse(json) : undefined;
  } catch {
    // Start afresh.
  }
  const raw = isRecord(saved) ? saved : {};
  const cache = isRecord(raw.cache) ? raw.cache : {};
  const os =
    typeof cache.platformOs === 'string' ? cache.platformOs : undefined;
  const settings = isRecord(raw.settings) ? raw.settings : {};
  // Up to version 4.2.0 the log was saved inside the state.
  const log = savedLog ?? raw.activityLog;
  return {
    activityLog: (Array.isArray(log) ? log : []).filter(isLogEntry),
    containerNames: Object.fromEntries(
      Object.entries(cache).filter(
        (entry): entry is [string, string] =>
          /^(default$|firefox-)/.test(entry[0]) && typeof entry[1] === 'string',
      ),
    ),
    cookieDeletedCounterSession: readCount(raw.cookieDeletedCounterSession),
    cookieDeletedCounterTotal: readCount(raw.cookieDeletedCounterTotal),
    lists: readLists(isRecord(raw.lists) ? raw.lists : {}),
    os,
    settings: normalizeSettings(
      Object.fromEntries(
        Object.entries(settings).map(([name, setting]) => [
          name,
          isRecord(setting) ? setting.value : undefined,
        ]),
      ),
      os,
    ),
  };
};

/** What is saved of the state. The log is saved on its own. */
export const toSavedState = (state: State): string =>
  JSON.stringify({
    cache: { ...state.containerNames, platformOs: state.os },
    cookieDeletedCounterSession: state.cookieDeletedCounterSession,
    cookieDeletedCounterTotal: state.cookieDeletedCounterTotal,
    lists: state.lists,
    settings: Object.fromEntries(
      toStoredSettings(state.settings).map((setting) => [
        setting.name,
        setting,
      ]),
    ),
  });
