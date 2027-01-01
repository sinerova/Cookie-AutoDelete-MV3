// SPDX-License-Identifier: MIT
import { getListId } from './services/lists';
import { normalizeSettings } from './settings';
import type {
  ActivityLog,
  Change,
  Expression,
  ExpressionDraft,
  Lists,
  State,
} from './types';

const MAX_LOG_ENTRIES = 10;

/** A list in the order that decides which expression wins. */
const sortList = (list: readonly Expression[]): readonly Expression[] =>
  list.toSorted((a, b) =>
    a.listType === b.listType
      ? a.expression.localeCompare(b.expression)
      : b.listType.localeCompare(a.listType),
  );

/** Replaces some lists, and drops those that are empty. */
const withLists = (state: State, changed: Lists): State => ({
  ...state,
  lists: Object.fromEntries(
    Object.entries({ ...state.lists, ...changed }).filter(
      ([, list]) => list.length > 0,
    ),
  ),
});

/**
 * Adds the expressions that are not in their list yet. What one does not say comes
 * from the "_Default:<list type>" expression of its list, or of the default list.
 * One that is added along with others counts for those after it.
 */
const addExpressions = (
  state: State,
  drafts: readonly ExpressionDraft[],
): State => {
  /** List id and expression => rule, those just added included. */
  const known = new Map<string, Expression>(
    Object.entries(state.lists).flatMap(([id, list]) =>
      list.map((rule) => [`${id} ${rule.expression}`, rule] as const),
    ),
  );
  const added: Record<string, Expression[]> = {};
  for (const draft of drafts) {
    const storeId = getListId(state, draft.storeId);
    const expression = draft.expression.trim();
    const key = `${storeId} ${expression}`;
    if (known.has(key)) continue;
    const defaultsFrom = state.settings.contextualIdentities
      ? [storeId, 'default']
      : [storeId];
    const defaults = defaultsFrom
      .map((id) => known.get(`${id} _Default:${draft.listType}`))
      .find((rule) => rule?.listType === draft.listType);
    const { cleanAllCookies, cleanSiteData = [] } = { ...defaults, ...draft };
    const rule: Expression = {
      cookieNames: [],
      ...draft,
      cleanAllCookies,
      cleanSiteData,
      expression,
      id: crypto.randomUUID(),
      storeId,
    };
    known.set(key, rule);
    (added[storeId] ??= []).push(rule);
  }
  if (Object.keys(added).length === 0) return state;
  const lists = Object.entries(added).map(([id, rules]) => [
    id,
    sortList([...(state.lists[id] ?? []), ...rules]),
  ]);
  return withLists(state, Object.fromEntries(lists) as Lists);
};

/** Ignores an edit that would duplicate another expression of the list. */
const updateExpression = (state: State, edited: Expression): State => {
  const storeId = getListId(state, edited.storeId);
  const rule = { ...edited, expression: edited.expression.trim(), storeId };
  const list = state.lists[storeId] ?? [];
  const old = list.find(({ id }) => id === rule.id);
  if (!old) return state;
  const isDuplicate =
    rule.expression !== old.expression &&
    list.some(({ expression }) => expression === rule.expression);
  if (isDuplicate) return state;
  const changed = list.map((other) => (other === old ? rule : other));
  return withLists(state, { [storeId]: sortList(changed) });
};

const addToLog = (state: State, log: ActivityLog): State => {
  const count = log.recentlyCleaned;
  // Cookies of private windows are counted, but not logged.
  const isLogged = Object.keys(log.storeIds).length > 0 || log.siteDataCleaned;
  if (!state.settings.statLogging || (count === 0 && !isLogged)) return state;
  return {
    ...state,
    activityLog: isLogged
      ? [log, ...state.activityLog].slice(0, MAX_LOG_ENTRIES)
      : state.activityLog,
    cookieDeletedCounterSession: state.cookieDeletedCounterSession + count,
    cookieDeletedCounterTotal: state.cookieDeletedCounterTotal + count,
  };
};

export const createState = (os?: string): State => ({
  activityLog: [],
  containerNames: {},
  cookieDeletedCounterSession: 0,
  cookieDeletedCounterTotal: 0,
  lists: {},
  os,
  settings: normalizeSettings({}, os),
});

/** The state after a change, or the same object if nothing changed. */
export const reduce = (state: State, change: Change): State => {
  switch (change.type) {
    case 'addExpressions':
      return addExpressions(state, change.expressions);
    case 'updateExpression':
      return updateExpression(state, change.expression);
    case 'removeExpression': {
      const storeId = getListId(state, change.storeId);
      const list = state.lists[storeId] ?? [];
      return withLists(state, {
        [storeId]: list.filter(({ id }) => id !== change.id),
      });
    }
    case 'removeList':
      return withLists(state, { [change.storeId]: [] });
    case 'clearExpressions':
      return { ...state, lists: {} };
    case 'updateSettings': {
      const settings = { ...state.settings, ...change.settings };
      return { ...state, settings: normalizeSettings(settings, state.os) };
    }
    case 'resetSettings':
      return { ...state, settings: normalizeSettings({}, state.os) };
    case 'resetAll':
      return createState(state.os);
    case 'resetCounters':
      return {
        ...state,
        cookieDeletedCounterSession: 0,
        cookieDeletedCounterTotal: 0,
      };
    case 'removeActivity':
      return {
        ...state,
        activityLog: state.activityLog.filter(
          ({ dateTime }) => dateTime !== change.dateTime,
        ),
      };
    case 'clearActivities':
      return { ...state, activityLog: [] };
    case 'sessionStarted':
      return {
        ...state,
        cookieDeletedCounterSession: 0,
        os: change.os,
        settings: normalizeSettings(state.settings, change.os),
      };
    case 'containersChanged':
      return { ...state, containerNames: change.names };
    case 'cleanedUp':
      return addToLog(state, change.log);
    default:
      // From a page of another version of the extension.
      return state;
  }
};
