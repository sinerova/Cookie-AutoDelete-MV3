/**
 * Copyright (c) 2017-2022 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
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

import { combineReducers } from 'redux';
import type { ReduxAction } from '../typings/ReduxConstants';
import { initialState } from './State';

// Tests if the expression already exists in the list
const hasExpression = (
  list: ReadonlyArray<Expression>,
  action: { payload: Expression },
) => list.some((expObj) => expObj.expression === action.payload.expression);

// Creates a new Expression object to be stored in the list
const newExpressionObject = (
  action: { payload: Expression },
  id: string = crypto.randomUUID(),
) => ({
  ...action.payload,
  cookieNames: !action.payload.cookieNames ? [] : action.payload.cookieNames,
  cleanSiteData: !action.payload.cleanSiteData
    ? []
    : action.payload.cleanSiteData,
  id,
  listType: !action.payload.listType ? 'WHITE' : action.payload.listType,
});

// Sorting algorithm for the expression list.
// Order is WHITE -> GREY -> Alphanumeric
const sortExpressionAlgorithm = (a: Expression, b: Expression) => {
  if (a.listType === 'WHITE' && b.listType === 'GREY') {
    return -1;
  }
  if (b.listType === 'WHITE' && a.listType === 'GREY') {
    return 1;
  }
  return a.expression.localeCompare(b.expression);
};

export const expression = (
  state: Expression,
  action: ReduxAction,
): Expression => {
  switch (action.type) {
    case 'UPDATE_EXPRESSION': {
      if (state.id === action.payload.id) {
        return newExpressionObject(action, state.id);
      }
      return state;
    }
    default:
      return state;
  }
};

export const expressions = (
  state: ReadonlyArray<Expression> = [],
  action: ReduxAction,
): ReadonlyArray<Expression> => {
  switch (action.type) {
    case 'ADD_EXPRESSION': {
      if (hasExpression(state, action)) {
        return state;
      }
      return [...state, newExpressionObject(action)].sort(
        sortExpressionAlgorithm,
      );
    }

    // Same result as one ADD_EXPRESSION per payload, sorted once.
    case 'ADD_EXPRESSIONS': {
      const known = new Set(state.map((expObj) => expObj.expression));
      const added: Expression[] = [];
      for (const payload of action.payload) {
        if (known.has(payload.expression)) continue;
        known.add(payload.expression);
        added.push(newExpressionObject({ payload }));
      }
      if (added.length === 0) return state;
      return [...state, ...added].sort(sortExpressionAlgorithm);
    }

    case 'UPDATE_EXPRESSION': {
      // Ignore an edit that would duplicate another expression in the list.
      if (
        state.some(
          (expObj) =>
            expObj.id !== action.payload.id &&
            expObj.expression === action.payload.expression,
        )
      ) {
        return state;
      }
      return state
        .map((e) => expression(e, action))
        .sort(sortExpressionAlgorithm);
    }

    case 'REMOVE_EXPRESSION':
      return state.filter((expObj) => expObj.id !== action.payload.id);

    case 'RESET_ALL':
      return [];

    default:
      return state;
  }
};

export const lists = (
  state: StoreIdToExpressionList = {},
  action: ReduxAction,
): StoreIdToExpressionList => {
  switch (action.type) {
    case 'ADD_EXPRESSION':
    case 'REMOVE_EXPRESSION':
    case 'UPDATE_EXPRESSION': {
      const newListObject = { ...state };
      newListObject[action.payload.storeId] = expressions(
        state[action.payload.storeId],
        action,
      );
      if (newListObject[action.payload.storeId].length === 0) {
        delete newListObject[action.payload.storeId];
      }
      return newListObject;
    }
    case 'ADD_EXPRESSIONS': {
      const byStore = new Map<string, Expression[]>();
      for (const payload of action.payload) {
        const batch = byStore.get(payload.storeId);
        if (batch) batch.push(payload);
        else byStore.set(payload.storeId, [payload]);
      }
      // Lists that gain nothing keep their array, so caches built for it stay valid.
      let newListObject: { [storeId: string]: ReadonlyArray<Expression> } =
        state;
      for (const [storeId, payload] of byStore) {
        const list = expressions(state[storeId], {
          payload,
          type: 'ADD_EXPRESSIONS',
        });
        if (list === state[storeId]) continue;
        if (newListObject === state) newListObject = { ...state };
        newListObject[storeId] = list;
      }
      return newListObject;
    }
    case 'REMOVE_LIST': {
      const newListObject = { ...state };
      delete newListObject[action.payload.toString()];
      return newListObject;
    }

    case 'CLEAR_EXPRESSIONS':
    case 'RESET_ALL':
      return {};

    default:
      return state;
  }
};

export const settings = (
  state = initialState.settings,
  action: ReduxAction,
): MapToSettingObject => {
  switch (action.type) {
    case 'UPDATE_SETTING': {
      const newObject = {
        ...state,
      };
      newObject[action.payload.name] = {
        ...action.payload,
      };
      return newObject;
    }

    case 'UPDATE_SETTINGS':
      return {
        ...state,
        ...Object.fromEntries(action.payload.map((s) => [s.name, { ...s }])),
      };

    case 'RESET_ALL':
    case 'RESET_SETTINGS':
      return initialState.settings;

    default:
      return state;
  }
};

export const cookieDeletedCounterTotal = (
  state = 0,
  action: ReduxAction,
): number => {
  switch (action.type) {
    case 'INCREMENT_COOKIE_DELETED_COUNTER':
      return state + action.payload;
    case 'RESET_ALL':
    case 'RESET_COOKIE_DELETED_COUNTER':
      return 0;
    default:
      return state;
  }
};

export const cookieDeletedCounterSession = (
  state = 0,
  action: ReduxAction,
): number => {
  switch (action.type) {
    case 'INCREMENT_COOKIE_DELETED_COUNTER':
      return state + action.payload;
    case 'RESET_ALL':
    case 'ON_STARTUP':
    case 'RESET_COOKIE_DELETED_COUNTER':
      return 0;
    default:
      return state;
  }
};

export const activityLog = (
  state: ReadonlyArray<ActivityLog> = [],
  action: ReduxAction,
): ReadonlyArray<ActivityLog> => {
  switch (action.type) {
    case 'ADD_ACTIVITY_LOG': {
      if (
        Object.keys(action.payload.storeIds).length > 0 ||
        action.payload.siteDataCleaned
      ) {
        return [action.payload, ...state].slice(0, 10);
      }
      return state;
    }
    case 'REMOVE_ACTIVITY_LOG': {
      return state.filter((log) => log.dateTime !== action.payload.dateTime);
    }

    case 'RESET_ALL':
    case 'CLEAR_ACTIVITY_LOG':
      return [];
    default:
      return state;
  }
};

export const cache = (
  state: CacheMap = {},
  action: ReduxAction,
): Record<string, any> => {
  switch (action.type) {
    case 'ADD_CACHE':
      return {
        ...state,
        ...action.payload,
      };

    case 'RESET_ALL':
      return {};

    default:
      return state;
  }
};

export default combineReducers({
  activityLog,
  cache,
  cookieDeletedCounterSession,
  cookieDeletedCounterTotal,
  lists,
  settings,
});
