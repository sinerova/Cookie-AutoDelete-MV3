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

const tabLogData = (
  tabId: number,
  changeInfo: browser.tabs.TabChangeInfo,
  tab: browser.tabs.Tab,
) => ({
  tabId,
  changeInfo: changeInfo.favIconUrl
    ? { ...changeInfo, favIconUrl: '***' }
    : changeInfo,
  partialTabInfo: createPartialTabInfo(tab),
});

export default class TabEvents extends StoreUser {
  public static onTabDiscarded(
    tabId: number,
    changeInfo: browser.tabs.TabChangeInfo,
    tab: browser.tabs.Tab,
  ): void {
    if (getSetting(StoreUser.store.getState(), SettingID.CLEAN_DISCARDED)) {
      if (changeInfo.discarded === true) {
        TabEvents.debugLog(
          'TabEvents.onTabDiscarded: Tab was discarded.  Executing cleanFromTabEvents',
          () => tabLogData(tabId, changeInfo, tab),
        );
        void TabEvents.cleanFromTabEvents();
      } else {
        TabEvents.debugLog(
          'TabEvents.onTabDiscarded:  Tab was not discarded.',
          () => tabLogData(tabId, changeInfo, tab),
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
    // CookieEvents already coalesces cookie bursts, so skip the delay below.
    if (changeInfo.cookieChanged) {
      TabEvents.getAllCookieActions(tab).catch((e) => {
        TabEvents.debugLog(
          `TabEvents.onTabUpdate: getAllCookieActions failed: ${e}`,
          undefined,
          'warn',
        );
      });
      return;
    }
    const logData = () => tabLogData(tabId, changeInfo, tab);
    if (!TabEvents.pendingTabUpdates.has(tabId)) {
      TabEvents.pendingTabUpdates.add(tabId);
      TabEvents.debugLog(
        'TabEvents.onTabUpdate: action delay has been set for ~750 ms.',
        logData,
      );
      setTimeout(() => {
        TabEvents.pendingTabUpdates.delete(tabId);
        TabEvents.debugLog(
          'TabEvents.onTabUpdate: actions will now commence.',
          logData,
        );
        // Read the tab again: it may have navigated or closed during the delay.
        browser.tabs
          .get(tabId)
          .then((currentTab) => TabEvents.getAllCookieActions(currentTab))
          .catch((e) => {
            TabEvents.debugLog(
              `TabEvents.onTabUpdate: skipped or failed for tab ${tabId}: ${e}`,
              undefined,
              'warn',
            );
          });
      }, 750);
    } else {
      TabEvents.debugLog(
        'TabEvents.onTabUpdate: actions delay is pending already.',
        logData,
      );
    }
  }

  public static onDomainChange(
    tabId: number,
    changeInfo: browser.tabs.TabChangeInfo,
    tab: browser.tabs.Tab,
  ): void {
    if (tab.status !== 'complete') return;
    if (changeInfo.status === undefined && changeInfo.url === undefined) return;
    const mainDomain = extractMainDomain(getHostname(tab.url));
    if (TabEvents.tabToDomain[tabId] === undefined && mainDomain !== '') {
      TabEvents.debugLog(
        'TabEvents.onDomainChange: First mainDomain set.',
        () => ({ ...tabLogData(tabId, changeInfo, tab), mainDomain }),
      );
      TabEvents.tabToDomain[tabId] = mainDomain;
      TabEvents.persist();
    } else if (
      TabEvents.tabToDomain[tabId] !== mainDomain &&
      (mainDomain !== '' ||
        (tab.url !== undefined && BLANK_OR_NTP_URLS.has(tab.url)))
    ) {
      // Unknown for a new tab that starts out blank.
      const oldMainDomain = TabEvents.tabToDomain[tabId] ?? '';
      TabEvents.tabToDomain[tabId] = mainDomain;
      TabEvents.persist();
      if (
        getSetting(StoreUser.store.getState(), SettingID.CLEAN_DOMAIN_CHANGE)
      ) {
        if (oldMainDomain === '') {
          TabEvents.debugLog(
            'TabEvents.onDomainChange: mainDomain has changed, but previous domain may have been a blank or new tab.  Not executing domainChangeCleanup',
            () => tabLogData(tabId, changeInfo, tab),
          );
          return;
        }
        TabEvents.debugLog(
          'TabEvents.onDomainChange: mainDomain has changed.  Executing domainChangeCleanup',
          () => ({
            ...tabLogData(tabId, changeInfo, tab),
            oldMainDomain,
            mainDomain,
          }),
        );
        void TabEvents.cleanFromTabEvents();
      } else {
        TabEvents.debugLog(
          'TabEvents.onDomainChange: mainDomain has changed, but cleanOnDomainChange is not enabled.  Not cleaning.',
          () => ({
            ...tabLogData(tabId, changeInfo, tab),
            oldMainDomain,
            mainDomain,
          }),
        );
      }
    } else {
      TabEvents.debugLog(
        'TabEvents.onDomainChange: mainDomain has not changed yet.',
        () => ({ ...tabLogData(tabId, changeInfo, tab), mainDomain }),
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
    if (!(tabId in TabEvents.tabToDomain)) return;
    TabEvents.debugLog(
      'TabEvents.onDomainChangeRemove: Tab was closed.  Removing old tabToDomain info.',
      () => ({ tabId, mainDomain: TabEvents.tabToDomain[tabId], removeInfo }),
    );
    delete TabEvents.tabToDomain[tabId];
    TabEvents.persist();
  }

  public static cleanFromTabEvents = async (): Promise<void> => {
    if (getSetting(StoreUser.store.getState(), SettingID.ACTIVE_MODE)) {
      if (await CleanupScheduler.isPending()) {
        TabEvents.debugLog(
          'TabEvents.cleanFromTabEvents:  A cleanup is scheduled already.  Cleaning will commence soon.',
        );
      } else {
        TabEvents.debugLog(
          'TabEvents.cleanFromTabEvents:  No cleanup scheduled.  Scheduling cleanup...',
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
    const partialTabInfo = createPartialTabInfo(tab);
    const cookies = await getAllCookiesForDomain(
      StoreUser.store.getState(),
      tab,
    );

    if (!cookies) {
      TabEvents.debugLog(
        'TabEvents.getAllCookieActions: Libs.getAllCookiesForDomain returned undefined.  Skipping Cookie Actions.',
        () => ({ partialTabInfo }),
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
        getSetting(
          StoreUser.store.getState(),
          SettingID.CLEANUP_SERVICEWORKERS,
        )) &&
      isAWebpage(tab.url) &&
      !tab.url.startsWith('file:') &&
      // Site data of private tabs is never cleaned automatically, so a marker
      // would only leave a trace of the visit.
      !tab.incognito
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
        TabEvents.debugLog(
          'TabEvents.getAllCookieActions:  A temporary cookie has been set for future BrowsingData cleaning as the site did not set any cookies yet.',
          () => ({ partialTabInfo, cadLSCookie: cookiesAttributes }),
        );
      } catch (e) {
        TabEvents.debugLog(
          `TabEvents.getAllCookieActions: could not set temporary cookie: ${e}`,
          () => ({ partialTabInfo }),
          'warn',
        );
      }
    }
    // Filter out cookie(s) that were set by this extension.
    const cookieLength = cookies.length - internalCookies.length;
    if (cookies.length !== cookieLength) {
      TabEvents.debugLog(
        'TabEvents.getAllCookieActions:  New Cookie Count after filtering out cookie set by extension',
        () => ({
          preFilterCount: cookies.length,
          newCookieCount: cookieLength,
        }),
      );
    }
    TabEvents.debugLog(
      'TabEvents.getAllCookieActions: executing checkIfProtected to update Icons and Title.',
    );
    await checkIfProtected(StoreUser.store.getState(), tab, cookieLength);

    // Exclude Firefox Android for browser icons and badge texts
    if (
      getSetting(StoreUser.store.getState(), SettingID.NUM_COOKIES_ICON) &&
      (StoreUser.store.getState().cache.platformOs || '') !== 'android'
    ) {
      TabEvents.debugLog(
        'TabEvents.getAllCookieActions: executing showNumberOfCookiesInIcon.',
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
