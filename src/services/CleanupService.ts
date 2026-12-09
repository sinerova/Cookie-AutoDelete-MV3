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
  CADCOOKIENAME,
  cadLog,
  detectBrowser,
  extractMainDomain,
  getHostname,
  getSetting,
  getSupportedSiteDataTypes,
  isAWebpage,
  isChrome,
  isFirefox,
  isFirefoxNotAndroid,
  prepareCleanupDomains,
  prepareCookieDomain,
  returnMatchedExpressionObject,
  returnOptionalCookieAPIAttributes,
  showNotification,
  siteDataToBrowser,
  SITEDATATYPES,
  sleep,
  throwErrorNotification,
  trimDot,
} from './Libs';
import {
  ListType,
  OpenTabStatus,
  ReasonClean,
  ReasonKeep,
  SettingID,
  SiteDataType,
  browserName,
} from '../typings/Enums';

/** Prepare a cookie for deletion */
export const prepareCookie = (
  cookie: browser.cookies.Cookie,
  debug = false,
): CookiePropertiesCleanup => {
  const cookieProperties = {
    ...cookie,
    hostname: '',
    mainDomain: '',
    preparedCookieDomain: prepareCookieDomain(cookie),
  };
  if (cookieProperties.preparedCookieDomain.startsWith('file:')) {
    cookieProperties.hostname = cookieProperties.preparedCookieDomain;
    cookieProperties.mainDomain = cookieProperties.preparedCookieDomain;
  } else {
    cookieProperties.hostname = getHostname(
      cookieProperties.preparedCookieDomain,
    );
    cookieProperties.mainDomain = extractMainDomain(cookieProperties.hostname);
  }
  if (debug) {
    cadLog(
      {
        msg: 'CleanupService.prepareCookie: results',
        x: {
          domain: cookie.domain,
          path: cookie.path,
          preparedCookieDomain: cookieProperties.preparedCookieDomain,
          mainDomain: cookieProperties.mainDomain,
          hostname: cookieProperties.hostname,
        },
      },
      debug,
    );
  }
  return cookieProperties;
};

/** Returns an object representing the cookie with internal flags */
export const isSafeToClean = (
  state: State,
  cookieProperties: CookiePropertiesCleanup,
  cleanupProperties: CleanupPropertiesInternal,
): CleanReasonObject => {
  const debug = getSetting(state, SettingID.DEBUG_MODE) as boolean;
  const {
    mainDomain,
    storeId,
    hostname,
    name,
    expirationDate,
    firstPartyDomain,
    session,
  } = cookieProperties;
  const partialCookieInfo = debug
    ? {
        mainDomain,
        storeId,
        hostname,
        name,
        expirationDate,
        firstPartyDomain,
        session,
      }
    : undefined;
  const {
    greyCleanup,
    openTabDomains,
    ignoreOpenTabs,
    matchedExpressionCache,
  } = cleanupProperties;
  const openTabStatus = ignoreOpenTabs
    ? OpenTabStatus.TabsWereIgnored
    : OpenTabStatus.TabsWasNotIgnored;
  if (debug) {
    cadLog(
      {
        msg: 'CleanupService.isSafeToClean:  Properties Debug',
        x: { partialCookieInfo, cleanupProperties, openTabStatus },
      },
      debug,
    );
  }

  // Tests if the main domain is open on that specific storeId/container
  const storeOpenTabs = openTabDomains[storeId];
  const isDomainOpen =
    storeOpenTabs instanceof Set
      ? storeOpenTabs.has(mainDomain)
      : Array.isArray(storeOpenTabs) && storeOpenTabs.includes(mainDomain);
  if (isDomainOpen) {
    if (debug) {
      cadLog(
        {
          msg: `CleanupService.isSafeToClean:  mainDomain found in openTabsDomain[${storeId}] - not cleaning.`,
          x: { partialCookieInfo, openTabsInStoreId: storeOpenTabs },
        },
        debug,
      );
    }
    return {
      cached: false,
      cleanCookie: false,
      cookie: cookieProperties,
      openTabStatus,
      reason: ReasonKeep.OpenTabs,
    };
  }

  // Checks the list for the first available match (cached per storeId+hostname within a cleanup pass)
  let matchedExpression: Expression | undefined;
  if (matchedExpressionCache) {
    const cacheKey = `${storeId}\0${hostname}`;
    if (matchedExpressionCache.has(cacheKey)) {
      matchedExpression = matchedExpressionCache.get(cacheKey);
    } else {
      matchedExpression = returnMatchedExpressionObject(
        state,
        storeId,
        hostname,
      );
      matchedExpressionCache.set(cacheKey, matchedExpression);
    }
  } else {
    matchedExpression = returnMatchedExpressionObject(state, storeId, hostname);
  }

  // Internal CAD Cookie Checks
  if (
    matchedExpression &&
    cookieProperties.name === CADCOOKIENAME &&
    (matchedExpression.listType === ListType.WHITE ||
      (matchedExpression.listType === ListType.GREY &&
        (greyCleanup ||
          (matchedExpression.cleanSiteData &&
            matchedExpression.cleanSiteData.length !== 0))))
  ) {
    cadLog(
      {
        msg: 'CleanupService.isSafeToClean:  Internal CAD Cookie.  Removing Cookie to trigger browsingData cleanups.',
        x: {
          partialCookieInfo,
          cleanSiteData: matchedExpression.cleanSiteData,
        },
      },
      debug,
    );
    return {
      cached: false,
      cleanCookie: true,
      cookie: cookieProperties,
      expression: matchedExpression,
      openTabStatus,
      reason: greyCleanup
        ? ReasonClean.CADSiteDataCookieRestart
        : ReasonClean.CADSiteDataCookie,
    };
  }

  // Check if cookie is expired.
  if (getSetting(state, SettingID.CLEAN_EXPIRED) as boolean) {
    const now = Math.ceil(Date.now() / 1000);
    if (expirationDate && expirationDate < now) {
      cadLog(
        {
          msg: `CleanupService.isSafeToClean:  Cookie Expired since ${expirationDate}.  Date.now is ${now}`,
          x: {
            partialCookieInfo,
            cleanSiteData: matchedExpression?.cleanSiteData,
          },
        },
        debug,
      );
      return {
        cached: false,
        cleanCookie: true,
        cookie: cookieProperties,
        expression: matchedExpression,
        openTabStatus,
        reason: greyCleanup
          ? ReasonClean.ExpiredCookieRestart
          : ReasonClean.ExpiredCookie,
      };
    }
  }

  // Startup cleanup checks
  if (greyCleanup && !matchedExpression) {
    cadLog(
      {
        msg: 'CleanupService.isSafeToClean:  unmatched and greyCleanup.  Safe to Clean',
        x: partialCookieInfo,
      },
      debug,
    );
    return {
      cached: false,
      cleanCookie: true,
      cookie: cookieProperties,
      openTabStatus,
      reason: ReasonClean.StartupNoMatchedExpression,
    };
  }

  if (
    greyCleanup &&
    matchedExpression &&
    matchedExpression.listType === ListType.GREY &&
    // Tests the cleanAllCookies flag and if it doesn't include that name or if there is no cookieNames
    ((matchedExpression.cleanAllCookies ?? true) ||
      (matchedExpression.cookieNames &&
        !matchedExpression.cookieNames.includes(cookieProperties.name)))
  ) {
    cadLog(
      {
        msg: 'CleanupService.isSafeToClean:  greyCleanup - matching Expression and cookie name was unchecked.  Safe to Clean.',
        x: { partialCookieInfo, matchedExpression },
      },
      debug,
    );
    return {
      cached: false,
      cleanCookie: true,
      cookie: cookieProperties,
      expression: matchedExpression,
      openTabStatus,
      reason: ReasonClean.StartupCleanupAndGreyList,
    };
  }

  // Normal cleanup checks
  if (!matchedExpression) {
    cadLog(
      {
        msg: 'CleanupService.isSafeToClean:  unmatched Expression.  Safe to Clean.',
        x: partialCookieInfo,
      },
      debug,
    );
    return {
      cached: false,
      cleanCookie: true,
      cookie: cookieProperties,
      openTabStatus,
      reason: ReasonClean.NoMatchedExpression,
    };
  }
  if (
    matchedExpression &&
    !(matchedExpression.cleanAllCookies ?? true) &&
    matchedExpression.cookieNames &&
    !matchedExpression.cookieNames.includes(cookieProperties.name)
  ) {
    cadLog(
      {
        msg: 'CleanupService.isSafeToClean:  matched Expression but unchecked cookie name.  Safe to Clean.',
        x: { partialCookieInfo, matchedExpression },
      },
      debug,
    );
    return {
      cached: false,
      cleanCookie: true,
      cookie: cookieProperties,
      expression: matchedExpression,
      openTabStatus,
      reason: ReasonClean.MatchedExpressionButNoCookieName,
    };
  }
  cadLog(
    {
      msg: 'CleanupService.isSafeToClean:  Matched Expression and cookie name.  Cookie stays!',
      x: { partialCookieInfo, matchedExpression },
    },
    debug,
  );
  return {
    cached: false,
    cleanCookie: false,
    cookie: cookieProperties,
    expression: matchedExpression,
    openTabStatus,
    reason: ReasonKeep.MatchedExpression,
  };
};

/** Clean cookies */
export const cleanCookies = async (
  state: State,
  markedForDeletion: CleanReasonObject[],
): Promise<void> => {
  const debug = getSetting(state, SettingID.DEBUG_MODE) as boolean;
  const promiseArr: Promise<unknown>[] = [];
  markedForDeletion.forEach((obj) => {
    const cookieProperties = obj.cookie;
    const cookieAPIProperties = returnOptionalCookieAPIAttributes(state, {
      firstPartyDomain: cookieProperties.firstPartyDomain,
      partitionKey: cookieProperties.partitionKey,
      storeId: cookieProperties.storeId,
    });
    const cookieRemove = {
      ...cookieAPIProperties,
      name: cookieProperties.name,
      url: cookieProperties.preparedCookieDomain,
    };
    // url: "http://domain.com" + cookies[i].path
    if (debug) {
      cadLog(
        {
          msg: 'CleanupService.cleanCookies: Cookie being removed through browser.cookies.remove via Promises:',
          x: cookieRemove,
        },
        debug,
      );
    }
    const promise = browser.cookies.remove(cookieRemove);
    promiseArr.push(promise);
  });
  await Promise.all(promiseArr);
};

// Cleanup of all cookies for domain.
export const clearCookiesForThisDomain = async (
  state: State,
  tab: browser.tabs.Tab,
): Promise<boolean> => {
  const hostname = getHostname(tab.url);
  const partitionFilter =
    isChrome(state.cache) || isFirefox(state.cache) ? { partitionKey: {} } : {};
  const getCookies = await browser.cookies.getAll(
    returnOptionalCookieAPIAttributes(state, {
      ...partitionFilter,
      domain: hostname,
      storeId: tab.cookieStoreId,
    }),
  );
  // Filter out our own CAD cookie that cleans up other Browsing Data
  const cookies = getCookies.filter((c) => c.name !== CADCOOKIENAME);

  if (cookies.length > 0) {
    const results = await Promise.allSettled(
      cookies.map((cookie) =>
        browser.cookies.remove(
          returnOptionalCookieAPIAttributes(state, {
            firstPartyDomain: cookie.firstPartyDomain,
            name: cookie.name,
            partitionKey: (cookie as CookiePropertiesCleanup).partitionKey,
            storeId: cookie.storeId,
            url: prepareCookieDomain(cookie),
          }) as {
            // This explicit type is required as cookies.remove requires these two
            // parameters, but url is not defined in cookies.Cookie as it is made
            // up of cookie.domain + cookie.path, and neither required parameters
            // can take 'undefined'.  returnOptionalCookieAPIAttributes has the
            // parameters set to Partial<CookiePropertiesCleanup>, which appends
            // '| undefined' to all parameters.
            name: string;
            url: string;
          },
        ),
      ),
    );
    const cookieDeletedCount = results.filter(
      (r) => r.status === 'fulfilled' && Boolean(r.value),
    ).length;
    showNotification(
      {
        duration: getSetting(state, SettingID.NOTIFY_DURATION) as number,
        msg: `${browser.i18n.getMessage('manualCleanSuccess', [
          browser.i18n.getMessage('cookiesText'),
          hostname,
        ])}\n${browser.i18n.getMessage('manualCleanRemoved', [
          cookieDeletedCount.toString(),
          cookies.length.toString(),
        ])}`,
      },
      getSetting(state, SettingID.NOTIFY_MANUAL) as boolean,
    );

    return cookieDeletedCount > 0;
  }

  showNotification(
    {
      duration: getSetting(state, SettingID.NOTIFY_DURATION) as number,
      msg: `${browser.i18n.getMessage('manualCleanNothing', [
        browser.i18n.getMessage('cookiesText'),
        hostname,
      ])}`,
    },
    getSetting(state, SettingID.NOTIFY_MANUAL) as boolean,
  );

  return cookies.length > 0;
};

export const clearLocalStorageForThisDomain = async (
  state: State,
  tab: browser.tabs.Tab,
): Promise<boolean> => {
  try {
    if (tab.id === undefined) throw new Error('Tab has no id.');
    let local = 0;
    let session = 0;
    const result = await browser.scripting.executeScript({
      // Runs inside the page, so it must be self-contained.
      func: () => {
        /* eslint-disable no-restricted-globals -- `window` is the page's here */
        const counts = {
          local: window.localStorage.length,
          session: window.sessionStorage.length,
        };
        window.localStorage.clear();
        window.sessionStorage.clear();
        return counts;
        /* eslint-enable no-restricted-globals */
      },
      target: { tabId: tab.id },
    });
    result.forEach((frame) => {
      local += frame.result?.local ?? 0;
      session += frame.result?.session ?? 0;
    });
    showNotification(
      {
        duration: getSetting(state, SettingID.NOTIFY_DURATION) as number,
        msg: `${browser.i18n.getMessage('manualCleanSuccess', [
          browser.i18n.getMessage('localStorageText'),
          getHostname(tab.url),
        ])}\n${browser.i18n.getMessage('removeStorageCount', [
          local.toString(),
          browser.i18n.getMessage('localStorageText'),
        ])}\n${browser.i18n.getMessage('removeStorageCount', [
          session.toString(),
          browser.i18n.getMessage('sessionStorageText'),
        ])}`,
      },
      getSetting(state, SettingID.NOTIFY_MANUAL) as boolean,
    );
    return true;
  } catch (e: unknown) {
    if (e instanceof Error) {
      throwErrorNotification(
        e,
        getSetting(state, SettingID.NOTIFY_DURATION) as number,
      );
    }
    await sleep(750);
    showNotification({
      duration: getSetting(state, SettingID.NOTIFY_DURATION) as number,
      msg: `${browser.i18n.getMessage('manualCleanNothing', [
        browser.i18n.getMessage('localStorageText'),
        getHostname(tab.url),
      ])}`,
    });
    return false;
  }
};

export const clearSiteDataForThisDomain = async (
  state: State,
  siteData: SiteDataType | 'All',
  hostname: string,
): Promise<boolean> => {
  if (hostname.trim() === '') return false;
  const debug = getSetting(state, SettingID.DEBUG_MODE) as boolean;
  cadLog(
    {
      msg: `CleanupService.clearSiteDataForThisDomain: Received ${siteData} clean request for ${hostname}.`,
    },
    debug,
  );
  const domains = prepareCleanupDomains(hostname, state.cache.browserDetect);
  const supportedSiteDataTypes = getSupportedSiteDataTypes(state.cache);
  if (siteData === 'All') {
    const siteDataAll: string[] = [];
    for (const sd of supportedSiteDataTypes) {
      await removeSiteData(
        state,
        sd,
        state.cache.browserDetect,
        domains,
        debug,
        false,
      );
      siteDataAll.push(browser.i18n.getMessage(`${siteDataToBrowser(sd)}Text`));
    }
    // To consolidate the notification shown, we do it out here.
    showNotification(
      {
        duration: getSetting(state, SettingID.NOTIFY_DURATION) as number,
        msg: browser.i18n.getMessage('activityLogSiteDataDomainsText', [
          siteDataAll.join(', '),
          domains.join(', '),
        ]),
        title: browser.i18n.getMessage('notificationTitleSiteData'),
      },
      getSetting(state, SettingID.NOTIFY_MANUAL) as boolean,
    );
  } else {
    if (!supportedSiteDataTypes.includes(siteData)) return false;
    await removeSiteData(
      state,
      siteData,
      state.cache.browserDetect,
      domains,
      debug,
      true,
    );
  }
  return true;
};

export const removeSiteData = async (
  state: State,
  siteData: SiteDataType,
  bName: browserName = detectBrowser(),
  domains: string[],
  debug: boolean,
  manual = false,
): Promise<boolean> => {
  if (domains.length === 0) return false;
  const listName = ((b: browserName) => {
    switch (b) {
      case browserName.Chrome:
        return 'origins';
      case browserName.Firefox:
      default:
        return 'hostnames';
    }
  })(bName);
  const sd = siteDataToBrowser(siteData);
  cadLog(
    {
      msg: `CleanupService.removeSiteData: Cleanup of ${listName} in ${bName} for ${sd}:`,
      x: domains,
    },
    debug,
  );
  try {
    await browser.browsingData.remove(
      {
        [listName]: domains,
      },
      {
        [sd]: true,
      },
    );
    showNotification(
      {
        duration: getSetting(state, SettingID.NOTIFY_DURATION) as number,
        msg: browser.i18n.getMessage('activityLogSiteDataDomainsText', [
          browser.i18n.getMessage(`${sd}Text`),
          domains.join(', '),
        ]),
        title: browser.i18n.getMessage('notificationTitleSiteData'),
      },
      manual && (getSetting(state, SettingID.NOTIFY_MANUAL) as boolean),
    );
    return true;
  } catch (e: unknown) {
    cadLog(
      {
        msg: `CleanupService.removeSiteData:  browser.browsingData.remove of ${listName} for ${sd} returned an error:`,
        type: 'error',
        x: e,
      },
      debug,
    );
    if (e instanceof Error) {
      throwErrorNotification(
        e,
        getSetting(state, SettingID.NOTIFY_DURATION) as number,
      );
    }

    return false;
  }
};

/** This will use the browsingData's hostname/origin attribute to delete any extra browsing data */
export const otherBrowsingDataCleanup = async (
  state: State,
  isSafeToCleanObjects: CleanReasonObject[],
): Promise<ActivityLog['browsingDataCleanup']> => {
  const browsingDataResult: ActivityLog['browsingDataCleanup'] = {};
  // Firefox for Android has no support for these.
  if (!isFirefoxNotAndroid(state.cache) && !isChrome(state.cache)) {
    return browsingDataResult;
  }
  const debug = getSetting(state, SettingID.DEBUG_MODE) as boolean;
  const enabledTypes = getSupportedSiteDataTypes(state.cache).filter(
    (siteData) =>
      getSetting(state, `${siteDataToBrowser(siteData)}Cleanup` as SettingID),
  );
  const results = await Promise.all(
    enabledTypes.map(async (siteData) => {
      const cleaned = await cleanSiteData(
        state,
        siteData,
        isSafeToCleanObjects,
        state.cache.browserDetect,
        debug,
      );
      return [siteData, cleaned] as const;
    }),
  );
  for (const [siteData, cleaned] of results) {
    browsingDataResult[siteData] = cleaned;
  }

  return browsingDataResult;
};

/**
 * Filters incoming objects with the site data to clean. (From Autoclean trigger)
 * @param state The State.
 * @param siteData The site data type
 * @param cleanReasonObjects Objects returned from isSafeToClean()
 * @param bName - Browser Name per browserDetect() function
 * @param debug True if debug mode.
 */
export const cleanSiteData = async (
  state: State,
  siteData: SiteDataType,
  cleanReasonObjects: CleanReasonObject[],
  bName: browserName = detectBrowser(),
  debug: boolean,
): Promise<string[]> => {
  const domains = cleanReasonObjects
    .filter((obj) => filterSiteData(obj, siteData, debug))
    .map((o) => o.cookie.domain)
    .filter((domain) => domain.trim() !== '');

  const cleanList: string[] = [];
  for (const domain of domains) {
    cleanList.push(...prepareCleanupDomains(domain, bName));
  }

  if (cleanList.length > 0) {
    const r = await removeSiteData(
      state,
      siteData,
      bName,
      [...new Set(cleanList)],
      debug,
      false,
    );
    if (r) {
      return domains;
    }
  }
  return [];
};

/** Filter the deleted cookies from site data type */
export const filterSiteData = (
  obj: CleanReasonObject,
  siteData: SiteDataType,
  debug = false,
): boolean => {
  const notProtectedByOpenTab = obj.reason !== ReasonKeep.OpenTabs;
  const notInAnyLists =
    obj.reason === ReasonClean.NoMatchedExpression ||
    obj.reason === ReasonClean.StartupNoMatchedExpression;
  const isExpiredNotRestart = obj.reason === ReasonClean.ExpiredCookie;
  const isExpiredRestart = obj.reason === ReasonClean.ExpiredCookieRestart;
  // Cookies that matched no expression at all: CAD's own marker cookie and expired cookies.
  // (This condition used to be always true for cookies without an expression, because it
  // tested ReasonClean.CADSiteDataCookieRestart itself instead of comparing the reason with it.
  // Every reason that can reach this point without an expression is one of these four.)
  const isCADCookieNoExpression =
    (obj.reason === ReasonClean.CADSiteDataCookie ||
      obj.reason === ReasonClean.CADSiteDataCookieRestart ||
      isExpiredNotRestart ||
      isExpiredRestart) &&
    obj.expression === undefined;
  const nonBlankCookieHostName = obj.cookie.hostname.trim() !== '';
  // An expression without a site data list does not clean any site data.
  const cleanSiteDataInExpression =
    obj.expression?.cleanSiteData?.includes(siteData) ?? false;
  const isRestartCleanup =
    (isExpiredRestart && obj.expression?.listType === ListType.GREY) ||
    (obj.reason === ReasonClean.CADSiteDataCookieRestart &&
      obj.expression?.listType === ListType.GREY) ||
    obj.reason === ReasonClean.StartupCleanupAndGreyList;
  const canCleanSiteData =
    isCADCookieNoExpression || cleanSiteDataInExpression || isRestartCleanup;
  const r =
    (notInAnyLists || (notProtectedByOpenTab && canCleanSiteData)) &&
    nonBlankCookieHostName;
  if (debug) {
    const cro: CleanReasonObject = {
      ...obj,
      cookie: {
        ...obj.cookie,
        value: '***',
      },
    };
    cadLog(
      {
        msg: 'CleanupService.filterSiteData: debug data.',
        x: {
          notProtectedByOpenTab,
          notInAnyLists,
          siteData,
          isExpiredNotRestart,
          isExpiredRestart,
          isCADCookieNoExpression,
          cleanSiteDataInExpression,
          isRestartCleanup,
          canCleanSiteData,
          nonBlankCookieHostName,
          notOpenTabAndCanClean: notProtectedByOpenTab && canCleanSiteData,
          CleanReasonObject: cro,
        },
      },
      debug,
    );
    cadLog(
      {
        msg: `CleanupService.filterSiteData: ${siteData} cleanup returned ${r} for ${cro.cookie.hostname}`,
      },
      debug,
    );
  }
  return r;
};

/**
 * Store all tabs' host domains to prevent cookie deletion from those domains
 * returns empty object if we ignore all open Tabs
 * Tabs now grouped by container e.g. 'default', 'firefox-container-1', '0'
 */
export const returnContainersOfOpenTabDomains = async (
  ignoreOpenTabs: boolean,
  cleanDiscardedTabs: boolean,
): Promise<Record<string, string[]>> => {
  if (ignoreOpenTabs) {
    return {};
  }
  const tabs = await browser.tabs.query({
    windowType: 'normal',
  });
  const openTabs: { [k: string]: Set<string> } = {};
  for (const tab of tabs) {
    if (isAWebpage(tab.url) && (!cleanDiscardedTabs || !tab.discarded)) {
      // Chrome doesn't have tab.cookieStoreId, so rely on tab.incognito
      const cookieStoreId = tab.cookieStoreId || (tab.incognito ? '1' : '0');
      if (!openTabs[cookieStoreId]) {
        openTabs[cookieStoreId] = new Set<string>();
      }
      openTabs[cookieStoreId].add(extractMainDomain(getHostname(tab.url)));
    }
  }
  const openTabsArray: { [k: string]: string[] } = {};
  for (const id of Object.keys(openTabs)) {
    openTabsArray[id] = Array.from(openTabs[id]);
  }
  return openTabsArray;
};

/** Main function for cookie cleanup. Returns a list of domains that cookies and other site data were deleted from */
export const cleanCookiesOperation = async (
  state: State,
  cleanupProperties: CleanupProperties = {
    greyCleanup: false,
    ignoreOpenTabs: false,
  },
): Promise<Record<string, any>> => {
  const debug = getSetting(state, SettingID.DEBUG_MODE) as boolean;
  const deletedSiteDataArrays: ActivityLog['browsingDataCleanup'] = {};
  const setOfDeletedDomainCookies = new Set<string>();
  const cachedResults: Required<ActivityLog> = {
    dateTime: new Date().toString(),
    recentlyCleaned: 0,
    storeIds: {},
    browsingDataCleanup: {},
    siteDataCleaned: false,
  };
  // Scrub private cookieStores
  const storesIdsToScrub = ['firefox-private', 'private', '1'];
  const openTabDomainsRaw = await returnContainersOfOpenTabDomains(
    cleanupProperties.ignoreOpenTabs,
    getSetting(state, SettingID.CLEAN_DISCARDED) as boolean,
  );
  const openTabDomains: { [k: string]: Set<string> } = {};
  for (const [k, v] of Object.entries(openTabDomainsRaw)) {
    openTabDomains[k] = new Set(v);
  }
  const newCleanupProperties: CleanupPropertiesInternal = {
    ...cleanupProperties,
    matchedExpressionCache: new Map<string, Expression | undefined>(),
    openTabDomains,
  };

  const cookieStoreIds = new Set<string>();
  const detectedBrowser = state.cache.browserDetect || detectBrowser();

  // Manually add default containers.
  switch (detectedBrowser) {
    case browserName.Firefox:
      cookieStoreIds.add('firefox-default');
      if (await browser.extension.isAllowedIncognitoAccess()) {
        cookieStoreIds.add('firefox-private');
      }
      break;
    case browserName.Chrome:
      cookieStoreIds.add('0');
      if (await browser.extension.isAllowedIncognitoAccess()) {
        cookieStoreIds.add('1');
      }
      break;
    default:
      break;
  }

  const contextualIdentities = Boolean(
    getSetting(state, SettingID.CONTEXTUAL_IDENTITIES),
  );
  // Store cookieStoreIds from the contextualIdentities API
  if (contextualIdentities) {
    const contextualIdentitiesObjects =
      await browser.contextualIdentities.query({});

    for (const cio of contextualIdentitiesObjects) {
      cookieStoreIds.add(cio.cookieStoreId);
    }
  }

  // Store cookieStoreIds from the cookies API
  const cookieStores = (await browser.cookies.getAllCookieStores()) || [];
  for (const store of cookieStores) {
    if (contextualIdentities || !store.id.startsWith('firefox-container')) {
      cookieStoreIds.add(store.id);
    }
  }

  const partitionFilter =
    detectedBrowser === browserName.Chrome ||
    detectedBrowser === browserName.Firefox
      ? { partitionKey: {} }
      : {};
  const nonPrivateSafeToCleanObjects: CleanReasonObject[] = [];

  // Clean for each cookieStore jar
  for (const id of cookieStoreIds) {
    let cookies: browser.cookies.Cookie[] = [];
    try {
      cookies = await browser.cookies.getAll(
        returnOptionalCookieAPIAttributes(state, {
          ...partitionFilter,
          storeId: id,
        }),
      );
    } catch (e: unknown) {
      if (e instanceof Error) {
        cadLog(
          {
            msg: `CleanupService.cleanCookiesOperation:  browser.cookies.getAll for id: ${id} threw an error.`,
            type: 'error',
            x: e.message,
          },
          true,
        );
      }
    }

    // No cookies from specified container.  Skip rest of cleanup.
    if (!cookies || cookies.length === 0) continue;

    const isSafeToCleanObjects = cookies.map((cookie) => {
      return isSafeToClean(
        state,
        prepareCookie(cookie, debug),
        newCleanupProperties,
      );
    });

    if (debug) {
      // We need deep copying object to as to not change actual cookies
      const sanitized: CleanReasonObject[] = isSafeToCleanObjects.map((obj) => {
        return {
          ...obj,
          cookie: {
            ...obj.cookie,
            value: '***',
          },
        };
      });
      cadLog(
        {
          msg: 'CleanupService.cleanCookiesOperation:  isSafeToCleanObjects Result',
          x: sanitized,
        },
        debug,
      );
    }

    const markedForDeletion = isSafeToCleanObjects.filter((obj) => {
      const r = obj.cleanCookie && obj.cookie.hostname.trim() !== '';
      if (debug) {
        cadLog(
          {
            msg: `CleanupService.cleanCookiesOperation: Clean Cookies returned ${r} for ${obj.cookie.hostname}`,
          },
          debug,
        );
      }
      return r;
    });

    if (debug) {
      // We need deep copying object to as to not change actual cookies
      const sanitized: CleanReasonObject[] = markedForDeletion.map((obj) => {
        return {
          ...obj,
          cookie: {
            ...obj.cookie,
            value: '***',
          },
        };
      });
      cadLog(
        {
          msg: 'CleanupService.cleanCookiesOperation:  Cookies markedForDeletion Result',
          x: sanitized,
        },
        debug,
      );
    }

    try {
      await cleanCookies(state, markedForDeletion);
    } catch (e: unknown) {
      cadLog(
        {
          type: 'error',
          x: e,
        },
        true,
      );
      if (e instanceof Error) {
        throwErrorNotification(
          e,
          getSetting(state, SettingID.NOTIFY_DURATION) as number,
        );
      }
    }

    // Extract away the CAD Internal Cookie from Clean Entries.
    const removedCookies = markedForDeletion.filter((c) => {
      return c.cookie.name !== CADCOOKIENAME;
    });

    const isPrivateStore = storesIdsToScrub.includes(id);
    if (removedCookies.length !== 0 && !isPrivateStore) {
      cachedResults.storeIds[id] = removedCookies;
    }
    cachedResults.recentlyCleaned += removedCookies.length;
    if (!isPrivateStore) {
      removedCookies.forEach((obj) => {
        setOfDeletedDomainCookies.add(
          contextualIdentities
            ? `${obj.cookie.hostname} (${state.cache[obj.cookie.storeId]})`
            : obj.cookie.hostname,
        );
      });
      nonPrivateSafeToCleanObjects.push(...isSafeToCleanObjects);
    }
  }

  // Handle all other browsingData cleanups once across non-private stores.
  if (nonPrivateSafeToCleanObjects.length > 0) {
    const storeResults = await otherBrowsingDataCleanup(
      state,
      nonPrivateSafeToCleanObjects,
    );
    if (storeResults) {
      for (const sd of SITEDATATYPES) {
        if ((storeResults[sd] || []).length > 0) {
          cachedResults.siteDataCleaned = true;
          deletedSiteDataArrays[sd] = (deletedSiteDataArrays[sd] || []).concat(
            (storeResults[sd] as string[]).map((domain) => trimDot(domain)),
          );
        }
      }
    }
  }

  for (const sd of SITEDATATYPES) {
    cachedResults.browsingDataCleanup[sd] = deletedSiteDataArrays[sd]
      ? Array.from(new Set(deletedSiteDataArrays[sd] as string[]))
      : [];
  }

  for (const id of storesIdsToScrub) {
    delete cachedResults.storeIds[id];
  }

  return {
    cachedResults,
    setOfDeletedDomainCookies: Array.from(setOfDeletedDomainCookies),
  };
};
