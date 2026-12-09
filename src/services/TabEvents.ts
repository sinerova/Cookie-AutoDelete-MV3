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

import CleanupScheduler from './CleanupScheduler';
import {
  checkIfProtected,
  showNumberOfCookiesInIcon,
} from './BrowserActionService';
import {
  CADCOOKIENAME,
  cadLog,
  createPartialTabInfo,
  extractMainDomain,
  getAllCookiesForDomain,
  getHostname,
  getSetting,
  isAWebpage,
  isFirstPartyIsolate,
  isInternalURL,
  returnOptionalCookieAPIAttributes,
} from './Libs';
import { getSession, setSession } from './SessionState';
import StoreUser from './StoreUser';
import { SettingID } from '../typings/Enums';

const BLANK_OR_NTP_URLS = new Set([
  'about:blank',
  'about:home',
  'about:newtab',
  'chrome://newtab/',
  'edge://newtab/',
  'brave://newtab/',
]);

const sanitizeChangeInfoForLog = (
  changeInfo: browser.tabs.TabChangeInfo,
  debug: boolean,
): browser.tabs.TabChangeInfo =>
  debug && changeInfo.favIconUrl
    ? { ...changeInfo, favIconUrl: '***' }
    : changeInfo;

export default class TabEvents extends StoreUser {
  public static onTabDiscarded(
    tabId: number,
    changeInfo: browser.tabs.TabChangeInfo,
    tab: browser.tabs.Tab,
  ): void {
    if (getSetting(StoreUser.store.getState(), SettingID.CLEAN_DISCARDED)) {
      const debug = getSetting(
        StoreUser.store.getState(),
        SettingID.DEBUG_MODE,
      ) as boolean;
      const partialTabInfo = createPartialTabInfo(tab);
      const logChangeInfo = sanitizeChangeInfoForLog(changeInfo, debug);
      if (changeInfo.discarded === true) {
        cadLog(
          {
            msg: 'TabEvents.onTabDiscarded: Tab was discarded.  Executing cleanFromTabEvents',
            x: { tabId, changeInfo: logChangeInfo, partialTabInfo },
          },
          debug,
        );
        void TabEvents.cleanFromTabEvents();
      } else {
        cadLog(
          {
            msg: 'TabEvents.onTabDiscarded:  Tab was not discarded.',
            x: { tabId, changeInfo: logChangeInfo, partialTabInfo },
          },
          debug,
        );
      }
    }
  }
  public static onTabUpdate(
    tabId: number,
    changeInfo: browser.tabs.TabChangeInfo,
    tab: browser.tabs.Tab,
  ): void {
    if (tab.status !== 'complete') return;
    if (
      changeInfo.status === undefined &&
      changeInfo.url === undefined &&
      changeInfo.cookieChanged === undefined
    ) {
      return;
    }
    const debug = getSetting(
      StoreUser.store.getState(),
      SettingID.DEBUG_MODE,
    ) as boolean;
    const partialTabInfo = createPartialTabInfo(tab);
    const logChangeInfo = sanitizeChangeInfoForLog(changeInfo, debug);
    // CookieEvents already coalesces cookie bursts for 250ms; avoid adding another 750ms delay.
    if (changeInfo.cookieChanged) {
      TabEvents.getAllCookieActions(tab).catch((e) => {
        cadLog(
          {
            msg: `TabEvents.onTabUpdate: getAllCookieActions failed: ${e}`,
            type: 'warn',
          },
          debug,
        );
      });
      return;
    }
    if (!TabEvents.pendingTabUpdates.has(tabId)) {
      TabEvents.pendingTabUpdates.add(tabId);
      cadLog(
        {
          msg: 'TabEvents.onTabUpdate: action delay has been set for ~750 ms.',
          x: { tabId, changeInfo: logChangeInfo, partialTabInfo },
        },
        debug,
      );
      setTimeout(() => {
        TabEvents.pendingTabUpdates.delete(tabId);
        cadLog(
          {
            msg: 'TabEvents.onTabUpdate: actions will now commence.',
            x: { tabId, changeInfo: logChangeInfo, partialTabInfo },
          },
          debug,
        );
        Promise.resolve(browser.tabs.get(tabId))
          .then((freshTab) => TabEvents.getAllCookieActions(freshTab ?? tab))
          .catch((e) => {
            cadLog(
              {
                msg: `TabEvents.onTabUpdate: skipped or failed for tab ${tabId}: ${e}`,
                type: 'warn',
              },
              debug,
            );
          })
          .finally(() => {
            cadLog(
              {
                msg: 'TabEvents.onTabUpdate: actions have been processed and flag cleared.',
              },
              debug,
            );
          });
      }, 750);
    } else {
      cadLog(
        {
          msg: 'TabEvents.onTabUpdate: actions delay is pending already.',
          x: { tabId, changeInfo: logChangeInfo, partialTabInfo },
        },
        debug,
      );
    }
  }

  public static onDomainChange(
    tabId: number,
    changeInfo: browser.tabs.TabChangeInfo,
    tab: browser.tabs.Tab,
  ): void {
    const debug = getSetting(
      StoreUser.store.getState(),
      SettingID.DEBUG_MODE,
    ) as boolean;
    if (tab.status !== 'complete') return;
    if (changeInfo.status === undefined && changeInfo.url === undefined) return;
    const partialTabInfo = createPartialTabInfo(tab);
    const mainDomain = extractMainDomain(getHostname(tab.url));
    const logChangeInfo = sanitizeChangeInfoForLog(changeInfo, debug);
    if (TabEvents.tabToDomain[tabId] === undefined && mainDomain !== '') {
      cadLog(
        {
          msg: 'TabEvents.onDomainChange: First mainDomain set.',
          x: { tabId, changeInfo: logChangeInfo, mainDomain, partialTabInfo },
        },
        debug,
      );
      TabEvents.tabToDomain[tabId] = mainDomain;
      TabEvents.persist();
    } else if (
      TabEvents.tabToDomain[tabId] !== mainDomain &&
      (mainDomain !== '' ||
        (tab.url !== undefined && BLANK_OR_NTP_URLS.has(tab.url)))
    ) {
      const oldMainDomain = TabEvents.tabToDomain[tabId];
      TabEvents.tabToDomain[tabId] = mainDomain;
      TabEvents.persist();
      if (
        getSetting(StoreUser.store.getState(), SettingID.CLEAN_DOMAIN_CHANGE)
      ) {
        if (oldMainDomain === '') {
          cadLog(
            {
              msg: 'TabEvents.onDomainChange: mainDomain has changed, but previous domain may have been a blank or new tab.  Not executing domainChangeCleanup',
              x: { tabId, changeInfo: logChangeInfo, partialTabInfo },
            },
            debug,
          );
          return;
        }
        cadLog(
          {
            msg: 'TabEvents.onDomainChange: mainDomain has changed.  Executing domainChangeCleanup',
            x: {
              tabId,
              changeInfo: logChangeInfo,
              oldMainDomain,
              mainDomain,
              partialTabInfo,
            },
          },
          debug,
        );
        void TabEvents.cleanFromTabEvents();
      } else {
        cadLog(
          {
            msg: 'TabEvents.onDomainChange: mainDomain has changed, but cleanOnDomainChange is not enabled.  Not cleaning.',
            x: {
              tabId,
              changeInfo: logChangeInfo,
              oldMainDomain,
              mainDomain,
              partialTabInfo,
            },
          },
          debug,
        );
      }
    } else {
      cadLog(
        {
          msg: 'TabEvents.onDomainChange: mainDomain has not changed yet.',
          x: { tabId, changeInfo: logChangeInfo, mainDomain, partialTabInfo },
        },
        debug,
      );
    }
  }

  public static onDomainChangeRemove(
    tabId: number,
    removeInfo: {
      windowId: number;
      isWindowClosing: boolean;
    },
  ): void {
    cadLog(
      {
        msg: 'TabEvents.onDomainChangeRemove: Tab was closed.  Removing old tabToDomain info.',
        x: { tabId, mainDomain: TabEvents.tabToDomain[tabId], removeInfo },
      },
      getSetting(StoreUser.store.getState(), SettingID.DEBUG_MODE) as boolean,
    );
    delete TabEvents.tabToDomain[tabId];
    TabEvents.persist();
  }

  public static cleanFromTabEvents = async (): Promise<void> => {
    const debug = getSetting(
      StoreUser.store.getState(),
      SettingID.DEBUG_MODE,
    ) as boolean;
    if (getSetting(StoreUser.store.getState(), SettingID.ACTIVE_MODE)) {
      if (await CleanupScheduler.isPending()) {
        cadLog(
          {
            msg: 'TabEvents.cleanFromTabEvents:  A cleanup is scheduled already.  Cleaning will commence soon.',
          },
          debug,
        );
      } else {
        cadLog(
          {
            msg: 'TabEvents.cleanFromTabEvents:  No cleanup scheduled.  Scheduling cleanup...',
          },
          debug,
        );
        await CleanupScheduler.schedule();
      }
    }
  };

  public static getAllCookieActions = async (
    tab: browser.tabs.Tab,
  ): Promise<void> => {
    if (!tab.url || tab.url === '') return;
    if (isInternalURL(tab.url)) return;
    const debug = getSetting(
      StoreUser.store.getState(),
      SettingID.DEBUG_MODE,
    ) as boolean;
    const partialTabInfo = createPartialTabInfo(tab);
    const cookies = await getAllCookiesForDomain(
      StoreUser.store.getState(),
      tab,
    );

    if (!cookies) {
      cadLog(
        {
          msg: 'TabEvents.getAllCookieActions: Libs.getAllCookiesForDomain returned undefined.  Skipping Cookie Actions.',
          x: { partialTabInfo },
        },
        debug,
      );
      return;
    }

    const internalCookies = cookies.filter((c) => {
      return c.name === CADCOOKIENAME;
    });

    if (
      internalCookies.length === 0 &&
      (getSetting(StoreUser.store.getState(), SettingID.CLEANUP_CACHE) ||
        getSetting(StoreUser.store.getState(), SettingID.CLEANUP_INDEXEDDB) ||
        getSetting(
          StoreUser.store.getState(),
          SettingID.CLEANUP_LOCALSTORAGE,
        ) ||
        getSetting(StoreUser.store.getState(), SettingID.CLEANUP_PLUGINDATA) ||
        getSetting(
          StoreUser.store.getState(),
          SettingID.CLEANUP_SERVICEWORKERS,
        )) &&
      isAWebpage(tab.url) &&
      !tab.url.startsWith('file:')
    ) {
      const cookiesAttributes = returnOptionalCookieAPIAttributes(
        StoreUser.store.getState(),
        {
          expirationDate: Math.floor(Date.now() / 1000 + 31557600),
          firstPartyDomain: (await isFirstPartyIsolate(
            StoreUser.store.getState().cache,
          ))
            ? extractMainDomain(getHostname(tab.url))
            : '',
          name: CADCOOKIENAME,
          path: `/${crypto.randomUUID()}`,
          storeId: tab.cookieStoreId,
          url: tab.url,
          value: CADCOOKIENAME,
        },
      );
      try {
        await browser.cookies.set({ ...cookiesAttributes, url: tab.url });
        cadLog(
          {
            msg: 'TabEvents.getAllCookieActions:  A temporary cookie has been set for future BrowsingData cleaning as the site did not set any cookies yet.',
            x: { partialTabInfo, cadLSCookie: cookiesAttributes },
          },
          debug,
        );
      } catch (e) {
        cadLog(
          {
            msg: `TabEvents.getAllCookieActions: could not set temporary cookie: ${e}`,
            type: 'warn',
            x: { partialTabInfo },
          },
          debug,
        );
      }
    }
    // Filter out cookie(s) that were set by this extension.
    const cookieLength = cookies.length - internalCookies.length;
    if (cookies.length !== cookieLength) {
      cadLog(
        {
          msg: 'TabEvents.getAllCookieActions:  New Cookie Count after filtering out cookie set by extension',
          x: { preFilterCount: cookies.length, newCookieCount: cookieLength },
        },
        debug,
      );
    }
    cadLog(
      {
        msg: 'TabEvents.getAllCookieActions: executing checkIfProtected to update Icons and Title.',
      },
      debug,
    );
    await checkIfProtected(StoreUser.store.getState(), tab, cookieLength);

    // Exclude Firefox Android for browser icons and badge texts
    if (
      getSetting(StoreUser.store.getState(), SettingID.NUM_COOKIES_ICON) &&
      (StoreUser.store.getState().cache.platformOs || '') !== 'android'
    ) {
      cadLog(
        {
          msg: 'TabEvents.getAllCookieActions: executing showNumberOfCookiesInIcon.',
        },
        debug,
      );
      showNumberOfCookiesInIcon(tab, cookieLength);
    }
  };
  /** Reloads the tab -> domain map after the background was suspended. */
  public static async restore(): Promise<void> {
    TabEvents.tabToDomain = (await getSession('tabToDomain')) ?? {};
  }

  protected static persist(): void {
    setSession({ tabToDomain: TabEvents.tabToDomain }).catch(() => undefined);
  }

  // Add a delay to prevent multiple spawns of the browsingDataCleanup cookie.
  // Tracked per tab so that a pending update of one tab does not drop the updates of other tabs.
  protected static pendingTabUpdates = new Set<number>();

  protected static tabToDomain: { [key: number]: string } = {};
}
