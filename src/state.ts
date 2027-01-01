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

/** Looks up the expressions of each list by their text, those just added included. */
const createIndex = (lists: Lists) => {
  const index = new Map<string, Map<string, Expression>>();
  return (storeId: string): Map<string, Expression> => {
    const rules =
      index.get(storeId) ??
      new Map(lists[storeId]?.map((rule) => [rule.expression, rule]));
    index.set(storeId, rules);
    return rules;
  };
};

/**
 * Adds the expressions that are not in their list yet. What one does not say comes
 * from the "_Default:<list type>" expression of its list, or of the default list.
 * One that is added along with others counts for those after it.
 */
const addExpressions = (
  state: State,
  drafts: readonly ExpressionDraft[],
): State => {
  const getRules = createIndex(state.lists);
  const changed = new Set<string>();
  for (const draft of drafts) {
    const storeId = getListId(state, draft.storeId);
    const expression = draft.expression.trim();
    if (getRules(storeId).has(expression)) continue;
    const defaultsFrom = state.settings.contextualIdentities
      ? [storeId, 'default']
      : [storeId];
    const defaults = defaultsFrom
      .map((id) => getRules(id).get(`_Default:${draft.listType}`))
      .find((rule) => rule?.listType === draft.listType);
    const { cleanAllCookies, cleanSiteData = [] } = { ...defaults, ...draft };
    getRules(storeId).set(expression, {
      cookieNames: [],
      ...draft,
      cleanAllCookies,
      cleanSiteData,
      expression,
      id: crypto.randomUUID(),
      storeId,
    });
    changed.add(storeId);
  }
  if (changed.size === 0) return state;
  const lists = [...changed].map(
    (id) => [id, sortList([...getRules(id).values()])] as const,
  );
  return withLists(state, Object.fromEntries(lists));
};

/** Ignores an edit that would duplicate another expression of the list. */
const updateExpression = (state: State, edited: Expression): State => {
  const storeId = getListId(state, edited.storeId);
  const rule = { ...edited, expression: edited.expression.trim(), storeId };
  const list = state.lists[storeId] ?? [];
  const isDuplicate = list.some(
    ({ expression, id }) => id !== rule.id && expression === rule.expression,
  );
  if (isDuplicate || !list.some(({ id }) => id === rule.id)) return state;
  const changed = list.map((old) => (old.id === rule.id ? rule : old));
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
