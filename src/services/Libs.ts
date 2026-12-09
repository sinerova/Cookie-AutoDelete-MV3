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

import ipaddr from 'ipaddr.js';
import {
  ListType,
  SettingID,
  SiteDataType,
  browserName,
} from '../typings/Enums';

/* --- CONSTANTS --- */
export const CADCOOKIENAME = 'CookieAutoDeleteBrowsingDataCleanup';
export const SITEDATATYPES = [
  SiteDataType.CACHE,
  SiteDataType.INDEXEDDB,
  SiteDataType.LOCALSTORAGE,
  SiteDataType.PLUGINDATA,
  SiteDataType.SERVICEWORKERS,
];

/** Site data types supported for per-domain/origin removal on this browser. */
export const getSupportedSiteDataTypes = (
  cache: CacheMap,
): readonly SiteDataType[] =>
  isChrome(cache)
    ? SITEDATATYPES.filter((sd) => sd !== SiteDataType.PLUGINDATA)
    : SITEDATATYPES;

// https://en.wikipedia.org/wiki/Second-level_domain
const SECOND_LEVEL_DOMAINS = new Set([
  'biz',
  'com',
  'edu',
  'gov',
  'ltd',
  'mod',
  'net',
  'org',
  'police',
  'school',
]);

const WWW_PREFIX_RE = /^www[0-9a-z]?\./i;
const LEADING_DOT_RE = /^\./;
const NON_MATCHING_REGEXP = /(?!)/;

const INTERNAL_URL_PREFIXES = [
  'about:',
  'chrome:',
  'chrome-extension:',
  'moz-extension:',
  'safari-web-extension:',
  'edge:',
  'brave:',
  'devtools:',
  'view-source:',
  'data:',
  'javascript:',
];

export const isInternalURL = (url: string): boolean =>
  INTERNAL_URL_PREFIXES.some((prefix) => url.startsWith(prefix));

const escapeRegExp = (str: string): string =>
  str.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/* --- FUNCTIONS --- */
/**
 * Console Log Outputs - Mostly For Debugging
 */
export const cadLog = (x: CADLogItem, output: boolean): void => {
  if (!x.msg || x.msg.trim() === '') return;
  if (!output) return;
  const h = `CAD_${browser.runtime.getManifest().version}`;
  const cOut = [
    // eslint-disable-next-line no-console
    console.debug,
    // eslint-disable-next-line no-console
    console.error,
    // eslint-disable-next-line no-console
    console.info,
    // eslint-disable-next-line no-console
    console.log,
    // eslint-disable-next-line no-console
    console.warn,
  ];
  const cTypes = ['debug', 'error', 'info', 'log', 'warn'];
  let type = (x.type || 'debug').toLowerCase();
  if (!cTypes.includes(type)) {
    // eslint-disable-next-line no-console
    console.error(
      `${h} - Invalid Console Output Type given [ ${type} ].  Using [debug] instead.`,
    );
    type = 'debug';
  }
  // Try to determine what type of object it is.
  const tx = typeof x.x;
  let data = '';
  switch (tx) {
    case 'boolean':
    case 'number':
    case 'string':
      data = x.x.toString();
      break;
    case 'undefined':
      break;
    case 'object':
      data = JSON.stringify(x.x, null, 2);
      break;
    default:
      // eslint-disable-next-line no-console
      console.warn(
        `${h} - Received unexpected typeof [ ${tx} ].  Attempting to display it...`,
      );
      data = x.x.toString();
      break;
  }
  // Output to console.
  cOut[cTypes.indexOf(type)](`${h} - ${type} - ${x.msg}\n${data}`);
};

/**
 * Create Partial Cookie info for debug
 */
export const createPartialTabInfo = (
  tab: Partial<browser.tabs.Tab>,
): Partial<browser.tabs.Tab> => {
  return {
    cookieStoreId: tab.cookieStoreId,
    discarded: tab.discarded,
    id: tab.id,
    incognito: tab.incognito,
    status: tab.status,
    url: tab.url,
    windowId: tab.windowId,
  };
};

/**
 * Extract the main domain from sub domains
 *   - sub.sub.domain.com ==> domain.com
 * Local html directory/files will return itself
 */
export const extractMainDomain = (domain: string): string => {
  if (domain === '') return '';
  // return itself if it is a local html file or IP Address.
  if (domain.startsWith('file://') || ipaddr.isValid(domain)) return domain;

  // Delete a '.' if domain contains it at the end
  const eDot = domain.endsWith('.');
  const editedDomain = trimDot(domain);
  const partsOfDomain = editedDomain.split('.');
  const length = partsOfDomain.length;
  const secondLevel = partsOfDomain[length - 2];
  const topLevel = partsOfDomain[length - 1];

  // Check for country-code top level domain (e.g. .co.uk, .com.br, .ne.jp)
  if (
    length > 2 &&
    topLevel.length === 2 &&
    (secondLevel.length === 2 || SECOND_LEVEL_DOMAINS.has(secondLevel))
  ) {
    return `${partsOfDomain.slice(length - 3).join('.')}${eDot ? '.' : ''}`;
  }
  return `${partsOfDomain.slice(length - 2).join('.')}${eDot ? '.' : ''}`;
};

/**
 * This fetches all (first party) cookies for a given tab domain
 * @param state The webextension state
 * @param tab The tab to fetch all (first party) cookies for.
 */
export const getAllCookiesForDomain = async (
  state: State,
  tab: browser.tabs.Tab,
): Promise<browser.cookies.Cookie[] | undefined> => {
  if (!tab.url || tab.url === '') return;
  if (isInternalURL(tab.url)) return;
  const debug = getSetting(state, SettingID.DEBUG_MODE) as boolean;
  const partialTabInfo = createPartialTabInfo(tab);
  const { cookieStoreId, url } = tab;
  const hostname = getHostname(url);
  if (hostname === '') {
    cadLog(
      {
        msg: 'Libs.getAllCookiesForDomain:  hostname parsed empty for tab url.',
        x: { partialTabInfo, hostname },
      },
      debug,
    );
    return;
  }
  const cookies: browser.cookies.Cookie[] = [];
  const mainDomain = extractMainDomain(hostname);
  const partitionFilter =
    isChrome(state.cache) || isFirefox(state.cache) ? { partitionKey: {} } : {};

  if (hostname.startsWith('file:')) {
    const allCookies =
      (await browser.cookies.getAll(
        returnOptionalCookieAPIAttributes(state, {
          ...partitionFilter,
          storeId: cookieStoreId,
        }),
      )) ?? [];
    const regExp = new RegExp(escapeRegExp(hostname.slice(7))); // take out 'file://'
    cadLog(
      {
        msg: 'Libs.getAllCookiesForDomain:  Local File Regex to rest on cookie.path',
        x: { partialTabInfo, hostname, regExp: regExp.toString() },
      },
      debug,
    );
    allCookies
      .filter((c) => c.domain === '' && regExp.test(c.path))
      .forEach((cc) => cookies.push(cc));
  } else if (await isFirstPartyIsolate(state.cache)) {
    // Firefox Only - FirstPartyIsolation - original method + use_site variants in parallel
    const siteURL = new URL(url);
    const proto = siteURL.protocol.replace(':', '');
    const fpiDomains = [mainDomain, `(${proto},${mainDomain})`];
    if (siteURL.port) {
      fpiDomains.push(`(${proto},${mainDomain},${siteURL.port})`);
    }
    const fpiResults = await Promise.all(
      fpiDomains.map((firstPartyDomain) => {
        cadLog(
          {
            msg: 'Libs.getAllCookiesForDomain:  browser.cookies.getAll for domain (firstPartyIsolation).',
            x: {
              partialTabInfo,
              domain: hostname,
              firstPartyDomain,
            },
          },
          debug,
        );
        return browser.cookies.getAll(
          returnOptionalCookieAPIAttributes(state, {
            ...partitionFilter,
            domain: hostname,
            firstPartyDomain,
            storeId: cookieStoreId,
          }),
        );
      }),
    );
    fpiResults.forEach((group) =>
      (group ?? []).forEach((c) => cookies.push(c)),
    );
  } else {
    // Chrome / Firefox non-firstPartyIsolation
    cadLog(
      {
        msg: 'Libs.getAllCookiesForDomain:  browser.cookies.getAll for domain.',
        x: {
          partialTabInfo,
          domain: hostname,
        },
      },
      debug,
    );
    const cookiesDomain =
      (await browser.cookies.getAll(
        returnOptionalCookieAPIAttributes(state, {
          ...partitionFilter,
          domain: hostname,
          storeId: cookieStoreId,
        }),
      )) ?? [];
    cookiesDomain.forEach((c) => cookies.push(c));
  }

  cadLog(
    {
      msg: 'Libs.getAllCookiesForDomain:  Filtered Cookie Count',
      x: {
        partialTabInfo,
        tabURL: tab.url,
        hostname,
        cookieCount: cookies.length,
      },
    },
    debug,
  );

  return cookies;
};

/**
 * Gets the default expression options depending on the list/storeId.
 * If storeId is not default, it will try to get defaults set in default list
 * before using CAD defaults (all checked).
 * @param state The State (store.getState())
 * @param storeId The container id, or 'default'
 * @param listType The List Type
 */
export const getContainerExpressionDefault = (
  state: State,
  storeId: string,
  listType: ListType,
): Expression => {
  const getExpression = (list: string): Expression | undefined => {
    return state.lists[list]
      ? state.lists[list].find((exp) => {
          return (
            exp.listType === listType &&
            exp.expression === `_Default:${listType}`
          );
        })
      : undefined;
  };
  const exp: Expression = {
    expression: '',
    listType: ListType.WHITE,
    storeId: '',
  };
  const expDefault =
    storeId !== 'default' && getSetting(state, SettingID.CONTEXTUAL_IDENTITIES)
      ? getExpression('default') || exp
      : exp;
  return getExpression(storeId) || expDefault;
};

/**
 * Returns the host name of the url.
 *   - https://en.wikipedia.org/wiki/Cat ==> en.wikipedia.org
 *
 * Local file will return the directory of that file.
 *   - file:///home/user/documents/file.html ==> file:///home/user/documents
 *   - file:///D:/user/documents/file.html ==> file:///D:/user/documents
 */
export const getHostname = (urlToGetHostName: string | undefined): string => {
  if (!urlToGetHostName) {
    return '';
  }
  if (urlToGetHostName.startsWith('file:')) {
    // This assumes the browser supplied us with a valid local file url.
    // E.g. file:///C:/test.html or file:///home/user/test.html
    return urlToGetHostName.slice(0, urlToGetHostName.lastIndexOf('/'));
  }
  try {
    // Strip "www." (or www1., wwws., ...) only when another domain label follows,
    // so domains like "www.com" are not stripped to "com".
    const hostname = new URL(urlToGetHostName).hostname.replace(
      /^www[a-z0-9]?\.(?=[^.]+\.)/,
      '',
    );
    // Remove enclosing [ ] from IPv6 for ipaddr parsing
    if (hostname.startsWith('[') && hostname.endsWith(']')) {
      return hostname.slice(1, -1);
    }
    return hostname;
  } catch {
    return '';
  }
};

// Compiling a RegExp for every expression on every cookie is the hot spot of a cleanup.
const expressionRegExps = new Map<string, RegExp>();
const MAX_CACHED_REGEXPS = 2000;
const getExpressionRegExp = (exp: string): RegExp => {
  let regExp = expressionRegExps.get(exp);
  if (!regExp) {
    try {
      regExp = new RegExp(globExpressionToRegExp(exp));
    } catch {
      regExp = NON_MATCHING_REGEXP;
    }
    if (expressionRegExps.size >= MAX_CACHED_REGEXPS) expressionRegExps.clear();
    expressionRegExps.set(exp, regExp);
  }
  return regExp;
};

const parseInputIP = (input: string): ipaddr.IPv4 | ipaddr.IPv6 | undefined => {
  // Check if input is a valid IP Address (IPv4 or IPv6) (non-CIDR)
  // This takes care of IPv4-mapped IPv6 address (converts to IPv4 counterpart)
  let iip = ipaddr.isValid(input) ? ipaddr.process(input) : undefined;
  // Make sure the IP Address is a full four part decimal.
  if (
    iip &&
    iip.kind() === 'ipv4' &&
    !ipaddr.IPv4.isValidFourPartDecimal(input)
  ) {
    iip = undefined;
  }
  return iip;
};

const matchesExpression = (
  expression: Expression,
  input: string,
  iip: ipaddr.IPv4 | ipaddr.IPv6 | undefined,
  search: boolean,
): boolean => {
  const exp = expression.expression;
  if (iip) {
    const ipResult = matchIPInExpression(exp, iip);
    if (ipResult !== undefined) return ipResult;
  }
  return search
    ? getSearchResults(exp, input)
    : getExpressionRegExp(exp).test(input);
};

/**
 * Returns all matched Expressions from a single list.
 * Can pass in either a single list of Expression or the entire State
 * First checks for IP, then CIDR, then falls back to Regular Expression.
 * If no input given, return all expressions from that list.
 * @param lists The Container List of Expressions from State.lists
 * @param search whether we're searching for a regex or matching
 * @param input The string for testing
 * @param storeId The storeId/Container
 */
export const getMatchedExpressions = (
  lists: StoreIdToExpressionList,
  storeId: string,
  input?: string,
  search = false,
): ReadonlyArray<Expression> => {
  const expressions = lists[storeId] || [];
  if (expressions.length === 0 || !input || input.trim().length == 0)
    return expressions;
  const iip = parseInputIP(input);
  return expressions.filter((expression) =>
    matchesExpression(expression, input, iip, search),
  );
};

/**
 * Attempts to match an expression string in a variety of ways.
 * @param exp  string - The expression/domain string
 * @param input  string - The string to search for
 */
export const getSearchResults = (
  exp: Expression['expression'],
  input: string,
): boolean => {
  const inputTrim = input.trim();
  const inputLower = inputTrim.toLowerCase();
  const expLower = exp.toLowerCase();
  const expWithoutWildcard = expLower.startsWith('*.')
    ? expLower.slice(2)
    : expLower;
  try {
    const expRegex = new RegExp(globExpressionToRegExp(exp), 'i');
    if (expRegex.test(inputTrim)) return true;
  } catch {
    return false;
  }
  if (
    expLower.includes(inputLower) ||
    expWithoutWildcard.startsWith(inputLower)
  ) {
    return true;
  }
  try {
    const inputPattern = globExpressionToRegExp(inputTrim);
    if (new RegExp(inputPattern, 'i').test(exp)) return true;
    const isRawRegex = inputTrim.startsWith('/') && inputTrim.endsWith('/');
    if (!isRawRegex && inputPattern.endsWith('$')) {
      const prefixPattern = inputPattern.slice(0, -1);
      if (new RegExp(prefixPattern, 'i').test(exp)) return true;
    }
  } catch {
    return false;
  }
  return false;
};

/**
 * Gets the value of the setting
 */
export const getSetting = (
  state: State,
  settingName: SettingID,
): string | number | boolean => state.settings[settingName].value;

/**
 * Gets a sanitized cookieStoreId
 */
export const getStoreId = (state: State, storeId: string): string => {
  if (
    storeId === 'firefox-default' ||
    (!getSetting(state, SettingID.CONTEXTUAL_IDENTITIES) &&
      storeId !== 'firefox-private' &&
      isFirefox(state.cache)) ||
    (isChrome(state.cache) && storeId === '0')
  ) {
    return 'default';
  }
  if (isChrome(state.cache) && storeId === '1') {
    return 'private';
  }

  return storeId;
};

/**
 * Converts a expression to its regular expression equivalent
 */
export const globExpressionToRegExp = (glob: string): string => {
  const normalizedGlob = glob.trim();
  if (normalizedGlob.slice(0, 1) === '/' && normalizedGlob.slice(-1) === '/') {
    // Treat /str/ as regular expression str
    return normalizedGlob.slice(1, -1);
  }
  const wildStart = normalizedGlob.startsWith('*.');
  let body = normalizedGlob.slice(wildStart ? 2 : 0);
  // localFileToRegex escapes RegExp metacharacters in stored file:// expressions.
  // Unescape them first so they are not double-escaped into broken regex syntax.
  if (normalizedGlob.startsWith('file:')) {
    body = body.replace(/\\([.*+\-?^${}()|[\]\\])/g, '$1');
  }
  const escaped = body
    .replace(/[.+?^${}()|[\]\\/]/g, '\\$&')
    .replace(/\*/g, '.*');
  return `${wildStart ? '(^|\\.)' : '^'}${escaped}$`;
};

/**
 * Returns true if it is an IP (v4 or v6)
 */
export const isAnIP = (url: string | undefined): boolean => {
  if (!url) {
    return false;
  }
  const hostname = getHostname(url);
  return (
    ipaddr.IPv4.isValidFourPartDecimal(hostname) ||
    ipaddr.IPv6.isValid(hostname)
  );
};

/**
 * Returns true if it is a webpage or a local file
 */
export const isAWebpage = (URL: string | undefined): boolean => {
  if (!URL) {
    return false;
  }
  return !!(URL.match(/^http:/) || URL.match(/^https:/) || URL.match(/^file:/));
};

/**
 * Detects the browser from the extension's own URL scheme. Works in service
 * workers (no window/navigator access) and does not depend on UA sniffing.
 */
export const detectBrowser = (): browserName => {
  const url = browser.runtime.getURL('');
  if (typeof url !== 'string') return browserName.Unknown;
  if (url.startsWith('moz-extension:')) return browserName.Firefox;
  if (url.startsWith('chrome-extension:')) return browserName.Chrome;
  if (url.startsWith('safari-web-extension:')) return browserName.Safari;
  return browserName.Unknown;
};

/**
 * Test if browser is Chrome
 * @param cache Cache containing browserDetect
 */
export const isChrome = (cache: CacheMap): boolean => {
  return (
    Object.prototype.hasOwnProperty.call(cache, 'browserDetect') &&
    cache.browserDetect === browserName.Chrome
  );
};

/**
 * Test if browser is Safari (macOS or iOS)
 * @param cache Cache containing browserDetect
 */
export const isSafari = (cache: CacheMap): boolean => {
  return (
    Object.prototype.hasOwnProperty.call(cache, 'browserDetect') &&
    cache.browserDetect === browserName.Safari
  );
};

/**
 * Test if browser is Safari on iOS (or iPadOS)
 * @param cache Cache containing browserDetect and platformOs
 */
export const isSafariIOS = (cache: CacheMap): boolean => {
  return (
    isSafari(cache) &&
    Object.prototype.hasOwnProperty.call(cache, 'platformOs') &&
    cache.platformOs === 'ios'
  );
};

/**
 * Test if browser is Firefox (Desktop or Mobile/Android)
 * @param cache Cache containing browserDetect
 */
export const isFirefox = (cache: CacheMap): boolean => {
  return (
    Object.prototype.hasOwnProperty.call(cache, 'browserDetect') &&
    cache.browserDetect === browserName.Firefox
  );
};

/**
 * Test if browser is Firefox Mobile/Android
 * @param cache Cache containing browserDetect and platformOs
 */
export const isFirefoxAndroid = (cache: CacheMap): boolean => {
  return (
    isFirefox(cache) &&
    Object.prototype.hasOwnProperty.call(cache, 'platformOs') &&
    cache.platformOs === 'android'
  );
};

/**
 * Test if browser is Firefox but not Android/mobile version
 * @param cache Cache containing browserDetect and platformOs
 */
export const isFirefoxNotAndroid = (cache: CacheMap): boolean => {
  return (
    isFirefox(cache) &&
    Object.prototype.hasOwnProperty.call(cache, 'platformOs') &&
    cache.platformOs !== 'android'
  );
};

const FPI_CACHE_TTL_MS = 60_000;
let fpiCache: { value: boolean; expiresAt: number } | undefined;

export const clearFirstPartyIsolateCache = (): void => {
  fpiCache = undefined;
};

/**
 * Test for FirstPartyIsolation (Firefox).
 * Workaround for not needing Firefox 'Privacy' permission.
 */
export const isFirstPartyIsolate = async (
  cache?: CacheMap,
): Promise<boolean> => {
  // Chrome and Safari have no first party isolation; skip the probe call there.
  // An unknown browser is still probed.
  if (cache && (isChrome(cache) || isSafari(cache))) return false;
  if (cache && fpiCache && Date.now() < fpiCache.expiresAt) {
    return fpiCache.value;
  }
  return browser.cookies
    .getAll({
      domain: '',
    })
    .then(() => {
      // No error = most likely not enabled.
      if (cache) {
        fpiCache = { value: false, expiresAt: Date.now() + FPI_CACHE_TTL_MS };
      }
      return false;
    })
    .catch((e: unknown) => {
      // Error usually if firstPartyIsolate is enabled as it requires firstPartyDomain Property.
      const msg = e instanceof Error ? e.message : String(e ?? '');
      const result = msg.includes('firstPartyDomain');
      if (cache) {
        fpiCache = { value: result, expiresAt: Date.now() + FPI_CACHE_TTL_MS };
      }
      return result;
    });
};

/*
 * Checks if the hostname given is a local file
 */
export const localFileToRegex = (hostname: string): string => {
  if (hostname === '') return '';
  if (hostname.startsWith('file:') || hostname.indexOf('/') === 0) {
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Regular_Expressions#Escaping
    return hostname.replace(/[.*+\-?^${}()|[\]\\]/g, '\\$&');
  }
  return hostname; // Doesn't have a file path...return as is.
};

/**
 * Checks if given IP Address is in an Expression.
 * Attempts to match full IP Address, allows CIDR notation.
 * @param iip
 * @param exp
 */
export const matchIPInExpression = (
  exp: Expression['expression'],
  iip: ipaddr.IPv4 | ipaddr.IPv6,
): boolean | undefined => {
  // Check if expression is a single IP Address (IPv4 or IPv6), non CIDR
  if (ipaddr.isValid(exp)) {
    // This takes care of IPv4-mapped IPv6 address (converts to IPv4 counterpart)
    const eip = ipaddr.process(exp);
    // Returns false if trying to match IPv4 and IPv6 together.
    // Putting this through the match function below will throw error.
    if (iip.kind() !== eip.kind()) return false;
    // Both kinds match at this point.
    let bits = 0;
    switch (eip.kind()) {
      case 'ipv4':
        bits = 32;
        break;
      case 'ipv6':
        bits = 128;
        break;
    }
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore Needed otherwise TS complains about no compatibility in union signatures.
    return eip.match(iip, bits);
  } // Not a single IP Address in Expression.
  // Check for CIDR notation '10.0.0.0/8' or '::/48'
  const cidrNotation = exp.split('/');
  // [0] should be IP, [1] should be CIDR range number
  if (cidrNotation.length === 2) {
    if (ipaddr.isValid(cidrNotation[0])) {
      try {
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore Needed otherwise TS complains about no compatibility in union signatures.
        return iip.match(ipaddr.parseCIDR(exp));
      } catch {
        // Most likely an attempt to match IPv4 and IPv6 together,
        // or CIDR is invalid.
        return false;
      }
    } // First part is not a valid IP.  Fallback to Regexp.
  } // Expression Slash Array length not 2.  Fallback to Regexp.
  return undefined;
};

/**
 * Parse cookieStoreId for use in addExpressionUI...
 */
export const parseCookieStoreId = (
  contextualIdentities: boolean,
  cookieStoreId: string | undefined,
): string => {
  return !contextualIdentities ||
    (cookieStoreId && cookieStoreId === 'firefox-default')
    ? 'default'
    : cookieStoreId || 'default';
};

/**
 * Prepare Domains for all cleanups.
 */
export const prepareCleanupDomains = (
  domain: string,
  bName: browserName = detectBrowser(),
): string[] => {
  if (domain.trim() === '') return [];
  let d: string = domain.trim();
  const domains = new Set<string>();
  if (ipaddr.IPv4.isValidFourPartDecimal(d)) {
    domains.add(d);
  } else if (ipaddr.IPv6.isValid(d)) {
    domains.add(`[${d}]`);
  } else {
    // Most likely not an IPv4 or IPv6 address. Presuming domain.
    if (LEADING_DOT_RE.test(d)) {
      // dot at beginning.  .sub.doma.in(.)
      d = d.slice(1);
    }
    // at this point it should be all unison - sub.doma.in(.)
    domains.add(d); // sub.doma.in
    if (bName !== browserName.Chrome) {
      domains.add(`.${d}`); // .sub.doma.in
    }

    if (!WWW_PREFIX_RE.test(d)) {
      domains.add(`www.${d}`); // www.sub.doma.in
      if (bName !== browserName.Chrome) {
        domains.add(`.www.${d}`); // .www.sub.doma.in
      }
    }
  }

  if (bName === browserName.Chrome) {
    const origins: string[] = [];
    for (const host of domains) {
      origins.push(`http://${host}`);
      origins.push(`https://${host}`);
    }
    return origins;
  }

  return Array.from(domains);
};

/**
 * Puts the domain in the right format for browser.cookies.remove()
 */
export const prepareCookieDomain = (cookie: browser.cookies.Cookie): string => {
  let cookieDomain = cookie.domain.trim();
  if (cookieDomain.length === 0 && cookie.path.trim().length !== 0) {
    // No Domain - presuming local file (file:// protocol)
    return `file://${cookie.path}`;
  }

  if (ipaddr.IPv6.isValid(cookieDomain)) {
    cookieDomain = `[${cookieDomain}]`;
  }

  const sDot = cookieDomain.startsWith('.') ? 1 : 0;

  return `http${cookie.secure ? 's' : ''}://${cookieDomain.slice(sDot)}${
    cookie.path
  }`;
};

/**
 * Returns the first available matched expression (short-circuiting on first match).
 */
export const returnMatchedExpressionObject = (
  state: State,
  cookieStoreId: string,
  hostname: string,
): Expression | undefined => {
  const expressions = state.lists[getStoreId(state, cookieStoreId)] || [];
  if (expressions.length === 0 || !hostname || hostname.trim().length === 0) {
    return expressions[0];
  }
  const iip = parseInputIP(hostname);
  return expressions.find((expression) =>
    matchesExpression(expression, hostname, iip, false),
  );
};

/**
 * Return optional attributes for the Cookie API calls
 */
export const returnOptionalCookieAPIAttributes = (
  state: State | CacheMap,
  cookieAPIAttributes: Partial<CookiePropertiesCleanup> & {
    [x: string]: any;
  },
): Partial<CookiePropertiesCleanup> => {
  let attrs = cookieAPIAttributes;
  // Drop explicit undefined partitionKey so browsers don't reject it.
  if (
    Object.prototype.hasOwnProperty.call(attrs, 'partitionKey') &&
    attrs.partitionKey === undefined
  ) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { partitionKey, ...withoutPartitionKey } = attrs;
    attrs = withoutPartitionKey;
  }
  // Firefox only: make sure the firstPartyDomain attribute is part of the
  // call (set to undefined, i.e. no first party domain) unless the caller
  // already chose a value for it.
  if (
    isFirefox(state.cache) &&
    !Object.prototype.hasOwnProperty.call(attrs, 'firstPartyDomain')
  ) {
    return {
      ...attrs,
      firstPartyDomain: undefined,
    };
  }
  // Only remove FPI Property if it is NOT firefox.
  if (!isFirefox(state.cache)) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { firstPartyDomain, ...rest } = attrs;
    return rest;
  }
  return attrs;
};

/**
 * Shows a notification and clears it after `duration` seconds.
 * The timer only lives as long as the (suspendable) background does; a
 * notification that outlives it simply stays until the user dismisses it.
 */
const notify = (
  idPrefix: string,
  options: browser.notifications.CreateNotificationOptions,
  duration: number,
): void => {
  // Not every platform has notifications (Safari may not).
  if (!browser.notifications) return;
  const id = `${idPrefix}-${crypto.randomUUID()}`;
  browser.notifications.create(id, options);
  setTimeout(() => {
    browser.notifications.clear(id);
  }, duration * 1000);
};

/**
 * Show a notification
 * @param x Contains object consisting of:
 *          - duration: number in seconds
 *          - msg: notification content
 *          - title: notification title
 * @param display Whether to display the notification.
 */
export const showNotification = (
  x: {
    duration: number;
    msg: string;
    title?: string;
  },
  display = true,
): void => {
  if (!display) return;
  notify(
    'CAD-notification',
    {
      iconUrl: browser.runtime.getURL('icons/icon_48.png'),
      message: x.msg,
      title: `CAD ${browser.runtime.getManifest().version} - ${
        x.title ? x.title : browser.i18n.getMessage('manualActionNotification')
      }`,
      type: 'basic',
    },
    x.duration,
  );
};

/**
 * Makes the proper site data property key for browser.browsingData.remove.
 * i.e. Cache => cache ; LocalStorage => localStorage
 * @param siteData The Site Data to convert to browser format.
 */
export const siteDataToBrowser = (siteData: SiteDataType): string =>
  `${siteData[0].toLowerCase()}${siteData.slice(1)}`;

/**
 * Sleep execution for ms.
 * Ensures no 0 second setTimeout otherwise side effects.
 * Ensures we don't go over max signed 32-bit Int of 2,147,483,647
 */
export const sleep = (ms: number): Promise<any> => {
  return new Promise((r) =>
    setTimeout(r, ms < 250 ? 250 : ms > 2147483500 ? 2147483500 : ms),
  );
};

/**
 * Show an Error notification
 * @param e The Error (Error Object)
 * @param duration number in seconds
 */
export const throwErrorNotification = (e: Error, duration: number): void => {
  notify(
    'CAD-notification-failed',
    {
      iconUrl: browser.runtime.getURL('icons/icon_48_red.png'),
      message: e.message,
      title: browser.i18n.getMessage('errorText'),
      type: 'basic',
    },
    duration,
  );
};

/**
 * Trim leading and ending dot of a string
 */
export const trimDot = (str: string): string => str.replace(/^[.]+|[.]+$/g, '');

/**
 * Validate a single Expression.
 * Returns undefined if valid.  Otherwise returns an error message.
 * @param input The Domain Expression to validate.
 */
export const validateExpressionDomain = (input: string): string => {
  const inputTrim = input.trim();
  if (!inputTrim) return browser.i18n.getMessage('inputErrorEmpty');
  if (inputTrim.startsWith('/') && inputTrim.endsWith('/')) {
    // Regular Expression
    try {
      new RegExp(inputTrim.slice(1, -1));
    } catch (e) {
      return browser.i18n.getMessage('inputErrorRegExp', [`${e}`]);
    }
  } else {
    // not Regex
    if (inputTrim.startsWith('/')) {
      // missing end slash.
      return browser.i18n.getMessage('inputErrorSlashStartMissingEnd');
    }
    if (inputTrim.endsWith('/')) {
      // missing beginning slash, or not regex
      return browser.i18n.getMessage('inputErrorSlashEndMissingStart');
    }
    if (inputTrim.indexOf(',') !== -1) {
      // no commas allowed in non-regex
      return browser.i18n.getMessage('inputErrorComma');
    }
  }
  if (inputTrim.indexOf(' ') !== -1) {
    // no spaces allowed in hostnames or RegExp.
    return browser.i18n.getMessage('inputErrorSpace');
  }
  return '';
};
