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

import { ActionCreator, Dispatch } from 'redux';
import { ThunkAction } from 'redux-thunk';
import { checkIfProtected } from '../services/BrowserActionService';
import { cleanCookiesOperation } from '../services/CleanupService';
import {
  getContainerExpressionDefault,
  getSetting,
  getStoreId,
  isChrome,
  isFirefoxAndroid,
  showNotification,
  sleep,
} from '../services/Libs';
import type {
  ADD_ACTIVITY_LOG,
  ADD_EXPRESSION,
  ADD_EXPRESSIONS,
  CLEAR_ACTIVITY_LOG,
  CLEAR_EXPRESSIONS,
  COOKIE_CLEANUP,
  INCREMENT_COOKIE_DELETED_COUNTER,
  ReduxAction,
  REMOVE_ACTIVITY_LOG,
  REMOVE_EXPRESSION,
  REMOVE_LIST,
  RESET_ALL,
  RESET_COOKIE_DELETED_COUNTER,
  RESET_SETTINGS,
  UPDATE_EXPRESSION,
  UPDATE_SETTING,
  UPDATE_SETTINGS,
} from '../typings/ReduxConstants';
import { readSettingValue } from './Migrate';
import { initialState } from './State';
import type { ListType, SettingID } from '../typings/Enums';

export const addExpressionUI = (payload: Expression): ADD_EXPRESSION => ({
  payload,
  type: 'ADD_EXPRESSION',
});

export const addExpressionsUI = (
  payload: ReadonlyArray<Expression>,
): ADD_EXPRESSIONS => ({
  payload,
  type: 'ADD_EXPRESSIONS',
});

export const clearExpressionsUI = (): CLEAR_EXPRESSIONS => ({
  type: 'CLEAR_EXPRESSIONS',
});

export const removeExpressionUI = (payload: Expression): REMOVE_EXPRESSION => ({
  payload,
  type: 'REMOVE_EXPRESSION',
});
export const updateExpressionUI = (payload: Expression): UPDATE_EXPRESSION => ({
  payload,
  type: 'UPDATE_EXPRESSION',
});
export const removeListUI = (
  payload: keyof StoreIdToExpressionList,
): REMOVE_LIST => ({
  payload,
  type: 'REMOVE_LIST',
});

// Applies resolved container default options to a payload.
const applyContainerDefaults = (
  payload: Expression,
  storeId: string,
  defaultOptions: Expression,
): Expression => ({
  ...payload,
  cleanAllCookies:
    payload.cleanAllCookies !== undefined
      ? payload.cleanAllCookies
      : defaultOptions.cleanAllCookies,
  cleanSiteData: payload.cleanSiteData
    ? payload.cleanSiteData
    : defaultOptions.cleanSiteData || [],
  storeId,
});

// Sanitizes the payload's storeId and fills in the container's default options.
const withContainerDefaults = (
  state: State,
  payload: Expression,
): Expression => {
  const storeId = getStoreId(state, payload.storeId);
  const defaultOptions = getContainerExpressionDefault(
    state,
    storeId,
    payload.listType as ListType,
  );
  return applyContainerDefaults(payload, storeId, defaultOptions);
};

export const addExpression =
  (payload: Expression) =>
  (dispatch: Dispatch<ReduxAction>, getState: GetState): void => {
    dispatch({
      payload: withContainerDefaults(getState(), payload),
      type: 'ADD_EXPRESSION',
    });
    checkIfProtected(getState());
  };

// Adds many expressions with one state update, e.g. an import.
export const addExpressions =
  (payloads: ReadonlyArray<Expression>) =>
  (dispatch: Dispatch<ReduxAction>, getState: GetState): void => {
    const state = getState();
    // A _Default:<listType> expression earlier in the batch sets the defaults
    // of later ones, just as if each expression had been added on its own.
    const lists: { [storeId: string]: ReadonlyArray<Expression> } = {
      ...state.lists,
    };
    const stateSoFar: State = { ...state, lists };
    const defaultCache = new Map<string, Expression>();
    const seenDefaults = new Set<string>();
    const useDefaultFallback = Boolean(
      getSetting(state, 'contextualIdentities'),
    );
    const getCachedDefault = (storeId: string, listType: ListType) => {
      const key = `${storeId}\0${listType}`;
      let defaultOptions = defaultCache.get(key);
      if (!defaultOptions) {
        defaultOptions = getContainerExpressionDefault(
          stateSoFar,
          storeId,
          listType,
        );
        defaultCache.set(key, defaultOptions);
      }
      return defaultOptions;
    };
    const payload = payloads.map((p) => {
      const storeId = getStoreId(state, p.storeId);
      const exp = applyContainerDefaults(
        p,
        storeId,
        getCachedDefault(storeId, p.listType as ListType),
      );
      if (exp.expression.startsWith('_Default:')) {
        const defaultKey = `${storeId}\0${exp.expression}`;
        if (!seenDefaults.has(defaultKey)) {
          seenDefaults.add(defaultKey);
          const list = lists[storeId] ?? [];
          if (!list.some((e) => e.expression === exp.expression)) {
            const addedDefault: Expression = {
              ...exp,
              listType: exp.listType || 'WHITE',
            };
            lists[storeId] = [addedDefault, ...list];
            if (
              addedDefault.expression === `_Default:${addedDefault.listType}`
            ) {
              const suffix = `\0${addedDefault.listType}`;
              defaultCache.set(`${storeId}${suffix}`, addedDefault);
              if (storeId === 'default' && useDefaultFallback) {
                // Containers that cached the empty fallback now inherit this default.
                for (const [key, cached] of defaultCache) {
                  if (key.endsWith(suffix) && cached.expression === '') {
                    defaultCache.set(key, addedDefault);
                  }
                }
              }
            }
          }
        }
      }
      return exp;
    });
    dispatch({ payload, type: 'ADD_EXPRESSIONS' });
    checkIfProtected(getState());
  };

export const clearExpressions =
  () =>
  (dispatch: Dispatch<ReduxAction>, getState: GetState): void => {
    dispatch({
      type: 'CLEAR_EXPRESSIONS',
    });
    checkIfProtected(getState());
  };

export const removeExpression =
  (payload: Expression) =>
  (dispatch: Dispatch<ReduxAction>, getState: GetState): void => {
    dispatch({
      payload: {
        ...payload,
        // Sanitize the payload's storeId
        storeId: getStoreId(getState(), payload.storeId),
      },
      type: 'REMOVE_EXPRESSION',
    });
    checkIfProtected(getState());
  };

export const updateExpression =
  (payload: Expression) =>
  (dispatch: Dispatch<ReduxAction>, getState: GetState): void => {
    // Sanitize the payload's storeId
    const sanitizedStoreId = getStoreId(getState(), payload.storeId);
    dispatch({
      payload: {
        ...payload,
        storeId: sanitizedStoreId,
      },
      type: 'UPDATE_EXPRESSION',
    });
    checkIfProtected(getState());
  };

export const removeList =
  (payload: keyof StoreIdToExpressionList) =>
  (dispatch: Dispatch<ReduxAction>, getState: GetState): void => {
    dispatch({
      payload,
      type: 'REMOVE_LIST',
    });
    checkIfProtected(getState());
  };

export const addActivity = (payload: ActivityLog): ADD_ACTIVITY_LOG => ({
  payload,
  type: 'ADD_ACTIVITY_LOG',
});

export const clearActivities = (): CLEAR_ACTIVITY_LOG => ({
  type: 'CLEAR_ACTIVITY_LOG',
});

export const removeActivity = (payload: ActivityLog): REMOVE_ACTIVITY_LOG => ({
  payload,
  type: 'REMOVE_ACTIVITY_LOG',
});

export const incrementCookieDeletedCounter = (
  payload: number,
): INCREMENT_COOKIE_DELETED_COUNTER => ({
  payload,
  type: 'INCREMENT_COOKIE_DELETED_COUNTER',
});

export const resetCookieDeletedCounter = (): RESET_COOKIE_DELETED_COUNTER => ({
  type: 'RESET_COOKIE_DELETED_COUNTER',
});

export const updateSetting = (payload: Setting): UPDATE_SETTING => ({
  payload,
  type: 'UPDATE_SETTING',
});

// Changes many settings with one state update, e.g. an import, so side effects
// see the final values and not a mix of old and new ones.
export const updateSettings = (
  payload: ReadonlyArray<Setting>,
): UPDATE_SETTINGS => ({
  payload,
  type: 'UPDATE_SETTINGS',
});

export const resetSettings = (): RESET_SETTINGS => ({
  type: 'RESET_SETTINGS',
});

export const resetAll = (): RESET_ALL => ({
  type: 'RESET_ALL',
});

/** Settings that cannot work on this platform. */
const unusableSettings = (cache: CacheMap): SettingID[] => {
  if (isChrome(cache)) return ['contextualIdentities'];
  if (!isFirefoxAndroid(cache)) return [];
  return [
    'showNumOfCookiesInIcon',
    'cacheCleanup',
    'indexedDBCleanup',
    'localStorageCleanup',
    'serviceWorkersCleanup',
    'contextualIdentities',
    'contextMenus',
  ];
};

/**
 * Adds missing settings and repairs values that cannot be right, with at most one
 * state update.
 */
export const validateSettings: ActionCreator<
  ThunkAction<void, State, null, ReduxAction>
> = () => (dispatch, getState) => {
  const { cache, settings } = getState();
  const valid: { [name: string]: Setting['value'] } = {};
  for (const { name, value } of Object.values(initialState.settings)) {
    valid[name] = readSettingValue(name, settings[name]?.value) ?? value;
  }
  for (const id of unusableSettings(cache)) valid[id] = false;
  // Keep the autoclean delay between 1 second and 2147483 seconds (the largest
  // signed 32-bit number of milliseconds).
  valid.delayBeforeClean = Math.min(
    Math.max(Number(valid.delayBeforeClean), 1),
    2147483,
  );
  // Without the cookie count in the badge, the icon color has to show the list.
  if (!valid.showNumOfCookiesInIcon) valid.keepDefaultIcon = false;

  const payload = Object.entries(valid)
    .filter(([name, value]) => {
      const setting = settings[name];
      // Other versions stored more properties than these two.
      return setting?.value !== value || Object.keys(setting).length !== 2;
    })
    .map(([name, value]) => ({ name, value }));
  if (payload.length > 0) dispatch({ payload, type: 'UPDATE_SETTINGS' });
};

export const cookieCleanupUI = (
  payload: CleanupProperties,
): COOKIE_CLEANUP => ({
  payload,
  type: 'COOKIE_CLEANUP',
});

// Cookie Cleanup operation that is to be called from the React UI
export const cookieCleanup: ActionCreator<
  ThunkAction<Promise<void>, State, null, ReduxAction>
> = (options: CleanupProperties) => async (dispatch, getState) => {
  const { cachedResults, setOfDeletedDomainCookies } =
    await cleanCookiesOperation(getState(), options);
  const { browsingDataCleanup, recentlyCleaned, siteDataCleaned, storeIds } =
    cachedResults;

  if (getSetting(getState(), 'statLogging')) {
    if (recentlyCleaned !== 0) {
      dispatch(incrementCookieDeletedCounter(recentlyCleaned));
    }
    if (recentlyCleaned !== 0 || siteDataCleaned) {
      dispatch(addActivity(cachedResults));
    }
  }

  // Show notifications after cleanup
  if (getSetting(getState(), 'showNotificationAfterCleanup')) {
    const siteDataDomains = Object.values(browsingDataCleanup).flat();
    const domainsAll = new Set([
      ...Object.values(storeIds)
        .flat()
        .map(({ cookie }) => cookie.hostname),
      ...siteDataDomains,
    ]);

    if (setOfDeletedDomainCookies.length > 0) {
      // Cookie Notification
      const notifyMessage = browser.i18n.getMessage('notificationContent', [
        recentlyCleaned.toString(),
        domainsAll.size.toString(),
        setOfDeletedDomainCookies.slice(0, 5).join(', '),
      ]);
      showNotification({
        duration: getSetting(getState(), 'notificationOnScreen') as number,
        msg: `${notifyMessage} ...`,
        title: browser.i18n.getMessage('notificationTitle'),
      });
      await sleep(750);
    }
    // Here we just show a generic 'Site Data' cleaned instead of the specifics, with all domains.
    if (siteDataCleaned) {
      showNotification({
        duration: getSetting(getState(), 'notificationOnScreen') as number,
        msg: browser.i18n.getMessage('activityLogSiteDataDomainsText', [
          browser.i18n.getMessage('siteDataText'),
          [...new Set(siteDataDomains)].join(', '),
        ]),
        title: browser.i18n.getMessage('notificationTitleSiteData'),
      });
    }
  }
};
