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
  getTabCookieStoreId,
  isAWebpage,
  isChrome,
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

const openTabDomainSets = new WeakMap<readonly string[], Set<string>>();

const hasOpenTabDomain = (
  domains: readonly string[] | undefined,
  mainDomain: string,
): boolean => {
  if (!domains || domains.length === 0) return false;
  let set = openTabDomainSets.get(domains);
  if (!set) {
    set = new Set(domains);
    openTabDomainSets.set(domains, set);
  }
  return set.has(mainDomain);
};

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
  const { greyCleanup, openTabDomains, ignoreOpenTabs } = cleanupProperties;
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
  if (hasOpenTabDomain(openTabDomains[storeId], mainDomain)) {
    if (debug) {
      cadLog(
        {
          msg: `CleanupService.isSafeToClean:  mainDomain found in openTabsDomain[${storeId}] - not cleaning.`,
          x: { partialCookieInfo, openTabsInStoreId: openTabDomains[storeId] },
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

  // Checks the list for the first available match
  const matchedExpression = returnMatchedExpressionObject(
    state,
    storeId,
    hostname,
  );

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
    if (debug) {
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
    }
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
      if (debug) {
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
      }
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
    if (debug) {
      cadLog(
        {
          msg: 'CleanupService.isSafeToClean:  unmatched and greyCleanup.  Safe to Clean',
          x: partialCookieInfo,
        },
        debug,
      );
    }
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
    if (debug) {
      cadLog(
        {
          msg: 'CleanupService.isSafeToClean:  greyCleanup - matching Expression and cookie name was unchecked.  Safe to Clean.',
          x: { partialCookieInfo, matchedExpression },
        },
        debug,
      );
    }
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
    if (debug) {
      cadLog(
        {
          msg: 'CleanupService.isSafeToClean:  unmatched Expression.  Safe to Clean.',
          x: partialCookieInfo,
        },
        debug,
      );
    }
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
    if (debug) {
      cadLog(
        {
          msg: 'CleanupService.isSafeToClean:  matched Expression but unchecked cookie name.  Safe to Clean.',
          x: { partialCookieInfo, matchedExpression },
        },
        debug,
      );
    }
    return {
      cached: false,
      cleanCookie: true,
      cookie: cookieProperties,
      expression: matchedExpression,
      openTabStatus,
      reason: ReasonClean.MatchedExpressionButNoCookieName,
    };
  }
  if (debug) {
    cadLog(
      {
        msg: 'CleanupService.isSafeToClean:  Matched Expression and cookie name.  Cookie stays!',
        x: { partialCookieInfo, matchedExpression },
      },
      debug,
    );
  }
  return {
    cached: false,
    cleanCookie: false,
    cookie: cookieProperties,
    expression: matchedExpression,
    openTabStatus,
    reason: ReasonKeep.MatchedExpression,
  };
};

/** Removes the cookies. Returns those that were removed, and reports a failure. */
export const cleanCookies = async (
  state: State,
  markedForDeletion: CleanReasonObject[],
): Promise<CleanReasonObject[]> => {
  const debug = getSetting(state, SettingID.DEBUG_MODE) as boolean;
  const errors: unknown[] = [];
  const removed = await Promise.all(
    markedForDeletion.map(async (obj) => {
      const cookieProperties = obj.cookie;
      const cookieRemove = returnOptionalCookieAPIAttributes(state, {
        firstPartyDomain: cookieProperties.firstPartyDomain,
        name: cookieProperties.name,
        partitionKey: cookieProperties.partitionKey,
        storeId: cookieProperties.storeId,
        url: cookieProperties.preparedCookieDomain,
      }) as {
        name: string;
        url: string;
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
      try {
        await browser.cookies.remove(cookieRemove);
        return true;
      } catch (e: unknown) {
        errors.push(e);
        return false;
      }
    }),
  );
  if (errors.length > 0) {
    cadLog(
      {
        msg: `CleanupService.cleanCookies: ${errors.length} of ${removed.length} cookies could not be removed. The first error was:`,
        type: 'error',
        x: errors[0],
      },
      true,
    );
    if (errors[0] instanceof Error) {
      throwErrorNotification(
        errors[0],
        getSetting(state, SettingID.NOTIFY_DURATION) as number,
      );
    }
  }
  return markedForDeletion.filter((_, i) => removed[i]);
};

// Cleanup of all cookies for domain.
export const clearCookiesForThisDomain = async (
  state: SettingsAndCache,
  tab: browser.tabs.Tab,
): Promise<boolean> => {
  const hostname = getHostname(tab.url);
  const getCookies = await browser.cookies.getAll(
    returnOptionalCookieAPIAttributes(state, {
      // Include partitioned cookies (CHIPS, Total Cookie Protection).
      partitionKey: {},
      domain: hostname,
      storeId: getTabCookieStoreId(tab),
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
            partitionKey: cookie.partitionKey,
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
  state: SettingsAndCache,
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
  state: SettingsAndCache,
  siteData: SiteDataType | 'All',
  hostname: string,
  incognito: boolean,
): Promise<boolean> => {
  if (incognito && isChrome(state.cache)) {
    // Chrome's browsingData API only reaches the regular profile.
    showNotification(
      {
        duration: getSetting(state, SettingID.NOTIFY_DURATION) as number,
        msg: browser.i18n.getMessage('incognitoSiteDataText'),
      },
      getSetting(state, SettingID.NOTIFY_MANUAL) as boolean,
    );
    return false;
  }
  if (hostname.trim() === '') return false;
  const debug = getSetting(state, SettingID.DEBUG_MODE) as boolean;
  cadLog(
    {
      msg: `CleanupService.clearSiteDataForThisDomain: Received ${siteData} clean request for ${hostname}.`,
    },
    debug,
  );
  const domains = prepareCleanupDomains(hostname, state.cache.browserDetect);
  if (siteData === 'All') {
    await Promise.all(
      SITEDATATYPES.map((sd) =>
        removeSiteData(
          state,
          sd,
          state.cache.browserDetect,
          domains,
          debug,
          false,
        ),
      ),
    );
    const siteDataAll = SITEDATATYPES.map((sd) =>
      browser.i18n.getMessage(`${siteDataToBrowser(sd)}Text`),
    );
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
  state: SettingsAndCache,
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
    if (manual && (getSetting(state, SettingID.NOTIFY_MANUAL) as boolean)) {
      showNotification({
        duration: getSetting(state, SettingID.NOTIFY_DURATION) as number,
        msg: browser.i18n.getMessage('activityLogSiteDataDomainsText', [
          browser.i18n.getMessage(`${sd}Text`),
          domains.join(', '),
        ]),
        title: browser.i18n.getMessage('notificationTitleSiteData'),
      });
    }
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
  const enabledTypes = SITEDATATYPES.filter((siteData) =>
    getSetting(state, `${siteDataToBrowser(siteData)}Cleanup` as SettingID),
  );
  if (enabledTypes.length === 0) {
    return browsingDataResult;
  }
  const preparedDomainsCache = new Map<string, string[]>();
  const results = await Promise.all(
    enabledTypes.map(async (siteData) => {
      const cleaned = await cleanSiteData(
        state,
        siteData,
        isSafeToCleanObjects,
        state.cache.browserDetect,
        debug,
        preparedDomainsCache,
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
 * @param preparedDomainsCache Optional per-run cache of prepareCleanupDomains() results.
 */
export const cleanSiteData = async (
  state: State,
  siteData: SiteDataType,
  cleanReasonObjects: CleanReasonObject[],
  bName: browserName = detectBrowser(),
  debug: boolean,
  preparedDomainsCache?: Map<string, string[]>,
): Promise<string[]> => {
  const matchedDomains = new Set<string>();
  for (const obj of cleanReasonObjects) {
    if (filterSiteData(obj, siteData, debug)) {
      const domain = obj.cookie.domain;
      if (domain.trim() !== '') {
        matchedDomains.add(domain);
      }
    }
  }

  if (matchedDomains.size === 0) {
    return [];
  }

  // Many cookies share a domain: prepare each domain once (and reuse across site data types).
  const cleanList = new Set<string>();
  for (const domain of matchedDomains) {
    let prepared = preparedDomainsCache?.get(domain);
    if (!prepared) {
      prepared = prepareCleanupDomains(domain, bName);
      preparedDomainsCache?.set(domain, prepared);
    }
    for (const d of prepared) {
      cleanList.add(d);
    }
  }

  if (cleanList.size > 0) {
    const r = await removeSiteData(
      state,
      siteData,
      bName,
      [...cleanList],
      debug,
      false,
    );
    if (r) {
      return [...matchedDomains];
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
      const cookieStoreId = getTabCookieStoreId(tab);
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
  const bName = state.cache.browserDetect || detectBrowser();
  const knownBrowser =
    bName === browserName.Firefox || bName === browserName.Chrome;
  const contextualIdentities = Boolean(
    getSetting(state, SettingID.CONTEXTUAL_IDENTITIES),
  );
  // These do not depend on each other, so ask the browser for all at once.
  const [
    openTabDomains,
    incognitoAccess,
    contextualIdentitiesObjects,
    cookieStores,
  ] = await Promise.all([
    returnContainersOfOpenTabDomains(
      cleanupProperties.ignoreOpenTabs,
      getSetting(state, SettingID.CLEAN_DISCARDED) as boolean,
    ),
    knownBrowser && browser.extension.isAllowedIncognitoAccess(),
    contextualIdentities ? browser.contextualIdentities.query({}) : [],
    browser.cookies.getAllCookieStores(),
  ]);
  const newCleanupProperties: CleanupPropertiesInternal = {
    ...cleanupProperties,
    openTabDomains,
  };

  const cookieStoreIds = new Set<string>();

  // Manually add default containers.
  switch (bName) {
    case browserName.Firefox:
      cookieStoreIds.add('firefox-default');
      if (incognitoAccess) {
        cookieStoreIds.add('firefox-private');
      }
      break;
    case browserName.Chrome:
      cookieStoreIds.add('0');
      if (incognitoAccess) {
        cookieStoreIds.add('1');
      }
      break;
    default:
      break;
  }

  // Store cookieStoreIds from the contextualIdentities API
  for (const cio of contextualIdentitiesObjects) {
    cookieStoreIds.add(cio.cookieStoreId);
  }

  // Store cookieStoreIds from the cookies API
  for (const store of cookieStores || []) {
    if (contextualIdentities || !store.id.startsWith('firefox-container')) {
      cookieStoreIds.add(store.id);
    }
  }

  const nonPrivateSafeToCleanObjects: CleanReasonObject[] = [];

  // Read every cookie jar at once, then clean them in parallel and aggregate in a fixed order.
  const storeIds = [...cookieStoreIds];
  const cookiesOfStores = await Promise.all(
    storeIds.map(async (id) => {
      try {
        return await browser.cookies.getAll(
          returnOptionalCookieAPIAttributes(state, {
            partitionKey: {},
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
        return [];
      }
    }),
  );

  // Clean each cookieStore jar concurrently, keeping results indexed by storeIds order.
  const storeCleanupResults = await Promise.all(
    storeIds.map(async (id, index) => {
      const cookies = cookiesOfStores[index];

      // No cookies from specified container.  Skip rest of cleanup.
      if (!cookies || cookies.length === 0) return undefined;

      const isSafeToCleanObjects = cookies.map((cookie) =>
        isSafeToClean(
          state,
          prepareCookie(cookie, debug),
          newCleanupProperties,
        ),
      );

      if (debug) {
        // We need deep copying object to as to not change actual cookies
        const sanitized: CleanReasonObject[] = isSafeToCleanObjects.map(
          (obj) => ({
            ...obj,
            cookie: {
              ...obj.cookie,
              value: '***',
            },
          }),
        );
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
        const sanitized: CleanReasonObject[] = markedForDeletion.map((obj) => ({
          ...obj,
          cookie: {
            ...obj.cookie,
            value: '***',
          },
        }));
        cadLog(
          {
            msg: 'CleanupService.cleanCookiesOperation:  Cookies markedForDeletion Result',
            x: sanitized,
          },
          debug,
        );
      }

      // Extract away the CAD Internal Cookie from Clean Entries.
      const removedCookies = (
        await cleanCookies(state, markedForDeletion)
      ).filter((c) => c.cookie.name !== CADCOOKIENAME);

      return { id, isSafeToCleanObjects, removedCookies };
    }),
  );

  // Aggregate per-store results in deterministic storeIds order.
  for (const result of storeCleanupResults) {
    if (!result) continue;
    const { id, isSafeToCleanObjects, removedCookies } = result;
    const isPrivateStore = storesIdsToScrub.includes(id);
    if (removedCookies.length !== 0 && !isPrivateStore) {
      cachedResults.storeIds[id] = removedCookies;
    }
    cachedResults.recentlyCleaned += removedCookies.length;
    if (!isPrivateStore) {
      for (const obj of removedCookies) {
        setOfDeletedDomainCookies.add(
          contextualIdentities
            ? `${obj.cookie.hostname} (${state.cache[obj.cookie.storeId]})`
            : obj.cookie.hostname,
        );
      }
      for (const obj of isSafeToCleanObjects) {
        nonPrivateSafeToCleanObjects.push(obj);
      }
    }
  }

  // Handle all other browsingData cleanups once across non-private stores.
  const storeResults =
    nonPrivateSafeToCleanObjects.length > 0
      ? await otherBrowsingDataCleanup(state, nonPrivateSafeToCleanObjects)
      : undefined;

  for (const sd of SITEDATATYPES) {
    const cleanedDomains = storeResults?.[sd];
    if (cleanedDomains && cleanedDomains.length > 0) {
      cachedResults.siteDataCleaned = true;
      const trimmedDomains = new Set<string>();
      for (const domain of cleanedDomains) {
        trimmedDomains.add(trimDot(domain));
      }
      cachedResults.browsingDataCleanup[sd] = Array.from(trimmedDomains);
    } else {
      cachedResults.browsingDataCleanup[sd] = [];
    }
  }

  for (const id of storesIdsToScrub) {
    delete cachedResults.storeIds[id];
  }

  return {
    cachedResults,
    setOfDeletedDomainCookies: Array.from(setOfDeletedDomainCookies),
  };
};
