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

import {
  detectBrowser,
  getHostname,
  getTabCookieStoreId,
  returnMatchedExpressionObject,
} from './Libs';
import { browserName, ListType, SettingID } from '../typings/Enums';

type IconDetails = Parameters<typeof browser.action.setIcon>[0];
type SetIconWithCallback = (details: IconDetails, callback: () => void) => void;

/** The tab may have closed before its badge was updated, which is not an error. */
const ignoreClosedTab = (update: Promise<unknown>): void => {
  Promise.resolve(update).catch(() => undefined);
};

/**
 * Sets the icon of a tab, which may have closed meanwhile. Chrome logs an error for
 * a closed tab even when the promise is caught, unless a callback reads lastError.
 * Firefox accepts no callback.
 */
const setTabIcon = async (details: IconDetails): Promise<void> => {
  if (!browser.action.setIcon) return;
  if (detectBrowser() === browserName.Chrome) {
    await new Promise<void>((resolve) =>
      (browser.action.setIcon as SetIconWithCallback)(details, () => {
        void browser.runtime.lastError;
        resolve();
      }),
    );
    return;
  }
  try {
    await browser.action.setIcon(details);
  } catch {
    // The tab closed.
  }
};

// Show the # of cookies in icon
export const showNumberOfCookiesInIcon = (
  tab: browser.tabs.Tab,
  cookieLength: number,
): void => {
  if (browser.action.setBadgeText) {
    ignoreClosedTab(
      browser.action.setBadgeText({
        tabId: tab.id,
        text: `${cookieLength === 0 ? '' : cookieLength.toString()}`,
      }),
    );
  }
  if (browser.action.setBadgeTextColor) {
    ignoreClosedTab(
      browser.action.setBadgeTextColor({
        color: 'white',
        tabId: tab.id,
      }),
    );
  }
};

// Set BrowserAction Title with number of cookies in square brackets.
export const showNumberOfCookiesInTitle = async (
  tab: browser.tabs.Tab,
  otherInfo: {
    cookieLength?: number;
    listType?: string;
    platformOS?: string;
  },
): Promise<void> => {
  const mf = browser.runtime.getManifest();
  // Use Shortened Extension name for mobile.
  const tabTitle = `${otherInfo.platformOS === 'android' ? 'CAD' : mf.name} ${
    mf.version
  }`;

  try {
    // Only read the current title when it has to fill in something missing.
    const curData =
      otherInfo.cookieLength != null && otherInfo.listType
        ? null
        : /\[(.*)] \((\d*)\)/.exec(
            await browser.action.getTitle({
              tabId: tab.id,
            }),
          );
    const newData = {
      cookies: otherInfo.cookieLength ?? curData?.[2] ?? 0,
      list: otherInfo.listType || curData?.[1] || 'NO LIST',
    };

    await browser.action.setTitle({
      tabId: tab.id,
      title: `${tabTitle} [${newData.list}] (${newData.cookies})`,
    });
  } catch {
    // Tab may have closed before the title update completed.
  }
};

// Set Badge Color accordingly (to matching list)
const setBadgeColor = (tab: browser.tabs.Tab, color = 'default') => {
  const badgeBackgroundColor: { [key: string]: string } = {
    default: 'blue',
    red: 'red',
    yellow: '#e6a32e',
  };
  if (browser.action.setBadgeBackgroundColor) {
    ignoreClosedTab(
      browser.action.setBadgeBackgroundColor({
        color: badgeBackgroundColor[color],
        tabId: tab.id,
      }),
    );
  }
};

// Chrome resolves a relative icon path against the service worker script (bundles/),
// not the extension root, so always hand it the full extension URL.
export const iconPath = (suffix = ''): string =>
  browser.runtime.getURL(`icons/icon_48${suffix}.png`);

// Set Background icon color and badgeBackgroundColor accordingly.
const setIconColor = (
  tab: browser.tabs.Tab,
  keepDefault = false,
  color = 'default',
) => {
  void setTabIcon({
    path: {
      48: iconPath(keepDefault || color === 'default' ? '' : `_${color}`),
    },
    tabId: tab.id,
  });

  setBadgeColor(tab, color);
};

// Set background icon for browser.
export const setGlobalIcon = async (enabled: boolean): Promise<void> => {
  // This sets global icon
  if (browser.action.setIcon) {
    // Set Global Icon
    await browser.action.setIcon({
      path: { 48: iconPath(enabled ? '' : '_greyscale') },
    });

    const tabAwait =
      (await browser.tabs.query({
        windowType: 'normal',
      })) ?? [];
    const path = { 48: iconPath(enabled ? '' : '_greyscale') };
    await Promise.all(
      tabAwait
        .filter(
          (tab) => tab.id !== undefined && tab.id !== browser.tabs.TAB_ID_NONE,
        )
        .map((tab) => setTabIcon({ path, tabId: tab.id })),
    );
  }
};

// White listed sites (and unlisted sites without cookies) keep the default
// color, grey listed sites turn yellow and everything else turns red.
const listColor = (listType: ListType | undefined, cookieLength?: number) => {
  if (listType === ListType.WHITE) return 'default';
  if (listType === ListType.GREY) return 'yellow';
  return listType === undefined && cookieLength === 0 ? 'default' : 'red';
};

// Check if the site is protected and adjust the icon and titles appropriately
export const checkIfProtected = async (
  state: State,
  tab: browser.tabs.Tab | undefined = undefined,
  cookieLength?: number,
): Promise<void> => {
  const active = state.settings[SettingID.ACTIVE_MODE].value as boolean;
  let activeTabs: browser.tabs.Tab[] = [];

  if (tab) {
    activeTabs.push(tab);
  } else {
    // No tab provided - query all active tabs instead.
    activeTabs =
      (await browser.tabs.query({
        active: true,
        windowType: 'normal',
      })) ?? [];
  }

  await Promise.allSettled(
    activeTabs.map(async (aTab) => {
      const matchedExpression = returnMatchedExpressionObject(
        state,
        getTabCookieStoreId(aTab),
        getHostname(aTab.url || ''),
      );

      await showNumberOfCookiesInTitle(aTab, {
        platformOS: state.cache.platformOs,
        listType: matchedExpression?.listType ?? 'NO LIST',
        cookieLength,
      });

      // Can't set icons on Android.
      if (state.cache.platformOs === 'android') return;

      // A blank tab has no site whose cookies could be at risk.
      const color = getHostname(aTab.url)
        ? listColor(matchedExpression?.listType, cookieLength)
        : 'default';
      if (active) {
        setIconColor(
          aTab,
          state.settings[SettingID.KEEP_DEFAULT_ICON].value as boolean,
          color,
        );
      } else {
        setBadgeColor(aTab, color);
      }
    }),
  );
};
