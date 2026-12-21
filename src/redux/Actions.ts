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
import {
  ADD_ACTIVITY_LOG,
  ADD_EXPRESSION,
  ADD_EXPRESSIONS,
  CLEAR_ACTIVITY_LOG,
  CLEAR_EXPRESSIONS,
  COOKIE_CLEANUP,
  INCREMENT_COOKIE_DELETED_COUNTER,
  ReduxAction,
  ReduxConstants,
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
import { initialState } from './State';
import { ListType, SettingID } from '../typings/Enums';

export const addExpressionUI = (payload: Expression): ADD_EXPRESSION => ({
  payload,
  type: ReduxConstants.ADD_EXPRESSION,
});

export const addExpressionsUI = (
  payload: ReadonlyArray<Expression>,
): ADD_EXPRESSIONS => ({
  payload,
  type: ReduxConstants.ADD_EXPRESSIONS,
});

export const clearExpressionsUI = (
  payload: StoreIdToExpressionList,
): CLEAR_EXPRESSIONS => ({
  payload,
  type: ReduxConstants.CLEAR_EXPRESSIONS,
});

export const removeExpressionUI = (payload: Expression): REMOVE_EXPRESSION => ({
  payload,
  type: ReduxConstants.REMOVE_EXPRESSION,
});
export const updateExpressionUI = (payload: Expression): UPDATE_EXPRESSION => ({
  payload,
  type: ReduxConstants.UPDATE_EXPRESSION,
});
export const removeListUI = (
  payload: keyof StoreIdToExpressionList,
): REMOVE_LIST => ({
  payload,
  type: ReduxConstants.REMOVE_LIST,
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
      type: ReduxConstants.ADD_EXPRESSION,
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
      getSetting(state, SettingID.CONTEXTUAL_IDENTITIES),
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
              listType: exp.listType || ListType.WHITE,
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
    dispatch({ payload, type: ReduxConstants.ADD_EXPRESSIONS });
    checkIfProtected(getState());
  };

export const clearExpressions =
  (payload: StoreIdToExpressionList) =>
  (dispatch: Dispatch<ReduxAction>, getState: GetState): void => {
    dispatch({
      payload,
      type: ReduxConstants.CLEAR_EXPRESSIONS,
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
      type: ReduxConstants.REMOVE_EXPRESSION,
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
      type: ReduxConstants.UPDATE_EXPRESSION,
    });
    checkIfProtected(getState());
  };

export const removeList =
  (payload: keyof StoreIdToExpressionList) =>
  (dispatch: Dispatch<ReduxAction>, getState: GetState): void => {
    dispatch({
      payload,
      type: ReduxConstants.REMOVE_LIST,
    });
    checkIfProtected(getState());
  };

export const addActivity = (payload: ActivityLog): ADD_ACTIVITY_LOG => ({
  payload,
  type: ReduxConstants.ADD_ACTIVITY_LOG,
});

export const clearActivities = (): CLEAR_ACTIVITY_LOG => ({
  type: ReduxConstants.CLEAR_ACTIVITY_LOG,
});

export const removeActivity = (payload: ActivityLog): REMOVE_ACTIVITY_LOG => ({
  payload,
  type: ReduxConstants.REMOVE_ACTIVITY_LOG,
});

export const incrementCookieDeletedCounter = (
  payload: number,
): INCREMENT_COOKIE_DELETED_COUNTER => ({
  payload,
  type: ReduxConstants.INCREMENT_COOKIE_DELETED_COUNTER,
});

export const resetCookieDeletedCounter = (): RESET_COOKIE_DELETED_COUNTER => ({
  type: ReduxConstants.RESET_COOKIE_DELETED_COUNTER,
});

export const updateSetting = (payload: Setting): UPDATE_SETTING => ({
  payload,
  type: ReduxConstants.UPDATE_SETTING,
});

// Changes many settings with one state update, e.g. an import, so side effects
// see the final values and not a mix of old and new ones.
export const updateSettings = (
  payload: ReadonlyArray<Setting>,
): UPDATE_SETTINGS => ({
  payload,
  type: ReduxConstants.UPDATE_SETTINGS,
});

export const resetSettings = (): RESET_SETTINGS => ({
  type: ReduxConstants.RESET_SETTINGS,
});

export const resetAll = (): RESET_ALL => ({
  type: ReduxConstants.RESET_ALL,
});

// Validates the setting object and adds missing settings if it doesn't already exist in the initialState
export const validateSettings: ActionCreator<
  ThunkAction<void, State, null, ReduxAction>
> = () => (dispatch, getState) => {
  const { cache, settings } = getState();
  const initialSettings = initialState.settings;
  const settingKeys = Object.keys(settings);
  const initialSettingKeys = Object.keys(initialSettings);

  settingKeys.forEach((k) => {
    // Properties in a individual setting do not match up.  Repopulate from the default one and reuse existing value
    if (
      initialSettings[k] !== undefined &&
      Object.keys(settings[k]).length !== Object.keys(initialSettings[k]).length
    ) {
      dispatch({
        payload: {
          ...initialSettings[k],
          value: settings[k].value,
        },
        type: ReduxConstants.UPDATE_SETTING,
      });
    }
  });

  // Missing a setting
  if (settingKeys.length !== initialSettingKeys.length) {
    initialSettingKeys.forEach((k) => {
      if (settings[k] === undefined) {
        dispatch({
          payload: initialSettings[k],
          type: ReduxConstants.UPDATE_SETTING,
        });
      }
    });
  }

  function disableSettingIfTrue(s: Setting) {
    if (s && s.value) {
      dispatch({
        payload: {
          ...s,
          value: false,
        },
        type: ReduxConstants.UPDATE_SETTING,
      });
    }
  }

  // Settings that cannot work on this platform. Read the state again so the
  // defaults added above are included.
  const unusable: SettingID[] = [];
  if (isChrome(cache)) {
    unusable.push(
      SettingID.CONTEXTUAL_IDENTITIES,
      SettingID.CLEANUP_PLUGINDATA,
    );
  }
  if (isFirefoxAndroid(cache)) {
    unusable.push(
      SettingID.NUM_COOKIES_ICON,
      SettingID.CLEANUP_LOCALSTORAGE,
      SettingID.CONTEXTUAL_IDENTITIES,
      SettingID.CONTEXT_MENUS,
    );
  }
  const withDefaults = getState().settings;
  unusable.forEach((id) => disableSettingIfTrue(withDefaults[id]));

  const currentSettings = getState().settings;

  // Keep the autoclean delay between 1 second and 2147483 seconds (the
  // largest signed 32-bit number of milliseconds); reset it if not a number.
  const cleanDelay = Number(currentSettings[SettingID.CLEAN_DELAY].value);
  const validDelay = Number.isNaN(cleanDelay)
    ? initialSettings[SettingID.CLEAN_DELAY].value
    : Math.min(Math.max(cleanDelay, 1), 2147483);
  if (validDelay !== cleanDelay) {
    dispatch({
      payload: {
        name: SettingID.CLEAN_DELAY,
        value: validDelay,
      },
      type: ReduxConstants.UPDATE_SETTING,
    });
  }

  // If show cookie count in badge is disabled, force change icon color instead
  if (
    !currentSettings[SettingID.NUM_COOKIES_ICON].value &&
    currentSettings[SettingID.KEEP_DEFAULT_ICON].value
  ) {
    disableSettingIfTrue(currentSettings[SettingID.KEEP_DEFAULT_ICON]);
  }
};

export const cookieCleanupUI = (
  payload: CleanupProperties,
): COOKIE_CLEANUP => ({
  payload,
  type: ReduxConstants.COOKIE_CLEANUP,
});

// Cookie Cleanup operation that is to be called from the React UI
export const cookieCleanup: ActionCreator<
  ThunkAction<Promise<void>, State, null, ReduxAction>
> =
  (
    options: CleanupProperties = { greyCleanup: false, ignoreOpenTabs: false },
  ) =>
  async (dispatch, getState) => {
    const cleanupDoneObject = await cleanCookiesOperation(getState(), options);
    if (!cleanupDoneObject) return;
    const { setOfDeletedDomainCookies, cachedResults } = cleanupDoneObject;
    const { browsingDataCleanup, recentlyCleaned, siteDataCleaned } =
      cachedResults as ActivityLog;

    // Increment the count
    if (
      recentlyCleaned !== 0 &&
      getSetting(getState(), SettingID.STAT_LOGGING)
    ) {
      dispatch(incrementCookieDeletedCounter(recentlyCleaned));
    }

    if (
      (recentlyCleaned !== 0 || siteDataCleaned) &&
      getSetting(getState(), SettingID.STAT_LOGGING)
    ) {
      dispatch(addActivity(cachedResults));
    }

    // Show notifications after cleanup
    if (getSetting(getState(), SettingID.NOTIFY_AUTO)) {
      const domainsAll = new Set<string>();
      Object.values((cachedResults as ActivityLog).storeIds).forEach((v) => {
        v.forEach((d) => domainsAll.add(d.cookie.hostname));
      });
      const bDomains = new Set<string>();
      // Count for Summary Notification
      if (browsingDataCleanup) {
        for (const domains of Object.values(browsingDataCleanup)) {
          if (!domains || domains.length === 0) continue;
          domains.forEach((d) => bDomains.add(d));
        }
        bDomains.forEach((d) => domainsAll.add(d));
      }

      if (setOfDeletedDomainCookies.length > 0) {
        // Cookie Notification
        const notifyMessage = browser.i18n.getMessage('notificationContent', [
          recentlyCleaned.toString(),
          domainsAll.size.toString(),
          (setOfDeletedDomainCookies as string[]).slice(0, 5).join(', '),
        ]);
        showNotification({
          duration: getSetting(getState(), SettingID.NOTIFY_DURATION) as number,
          msg: `${notifyMessage} ...`,
          title: browser.i18n.getMessage('notificationTitle'),
        });
        await sleep(750);
      }
      // Here we just show a generic 'Site Data' cleaned instead of the specifics, with all domains.
      if (siteDataCleaned && browsingDataCleanup && bDomains.size > 0) {
        await showNotification({
          duration: getSetting(getState(), SettingID.NOTIFY_DURATION) as number,
          msg: browser.i18n.getMessage('activityLogSiteDataDomainsText', [
            browser.i18n.getMessage('siteDataText'),
            Array.from(bDomains).join(', '),
          ]),
          title: browser.i18n.getMessage('notificationTitleSiteData'),
        });
      }
    }
  };
