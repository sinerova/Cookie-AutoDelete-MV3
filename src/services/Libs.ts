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
const STRIP_WWW_RE = /^www[a-z0-9]?\.(?=[^.]+\.)/;

// Strip "www." (or www1., wwws., ...) only when another domain label follows,
// so domains like "www.com" are not stripped to "com".
const stripWwwPrefix = (hostname: string): string =>
  hostname.startsWith('www') ? hostname.replace(STRIP_WWW_RE, '') : hostname;

// Conservative ASCII fast path for plain lowercase http(s) URLs.
// Falls back to `new URL()` (by returning undefined) for uppercase, non-ASCII,
// punycode (xn--), ports, credentials, IPv6, numeric-starting TLDs (IPv4/octal/
// hex), or empty/dot-bounded labels.
const extractPlainHttpHostname = (url: string): string | undefined => {
  let start: number;
  if (url.startsWith('https://')) {
    start = 8;
  } else if (url.startsWith('http://')) {
    start = 7;
  } else {
    return undefined;
  }

  let end = start;
  let lastLabelStart = start;
  const len = url.length;
  while (end < len) {
    const c = url.charCodeAt(end);
    if (c === 47 || c === 63 || c === 35) {
      // '/', '?', '#' terminate the authority
      break;
    }
    if (c === 46) {
      // Reject leading or consecutive dots.
      if (end === lastLabelStart) return undefined;
      lastLabelStart = end + 1;
    } else if (!(
      (c >= 97 && c <= 122) || // a-z
      (c >= 48 && c <= 57) || // 0-9
      c === 45 // '-'
    )) {
      return undefined;
    }
    end++;
  }

  // Reject empty host, trailing dot, or non-letter-starting last label (IPv4/octal/hex).
  if (end === lastLabelStart) return undefined;
  const lastLabelFirst = url.charCodeAt(lastLabelStart);
  if (lastLabelFirst < 97 || lastLabelFirst > 122) return undefined;

  const host = url.slice(start, end);
  // Let `new URL()` validate IDNA/punycode labels.
  if (host.includes('xn--')) return undefined;
  return host;
};

const INTERNAL_URL_PREFIXES = [
  'about:',
  'chrome:',
  'chrome-extension:',
  'moz-extension:',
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

/**
 * Cheap pre-check before the ipaddr.js validators, which throw and catch
 * internally for every ordinary hostname (about 18 µs per call). Every IPv4
 * form ipaddr.js accepts starts with an ASCII digit and every IPv6 form
 * contains ':', so anything else can be skipped.
 */
const mayBeIP = (s: string): boolean => {
  const c = s.charCodeAt(0);
  return (c >= 48 && c <= 57) || s.includes(':');
};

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
  if (
    domain.startsWith('file://') ||
    (mayBeIP(domain) && ipaddr.isValid(domain))
  )
    return domain;

  // Find bounds without leading/trailing dots, preserving a single trailing dot if present.
  const eDot = domain.charCodeAt(domain.length - 1) === 46;
  let start = 0;
  let end = domain.length;
  while (start < end && domain.charCodeAt(start) === 46) start++;
  while (end > start && domain.charCodeAt(end - 1) === 46) end--;
  if (start === end) return eDot ? '.' : '';

  let sliceStart = start;
  const lastDot = domain.lastIndexOf('.', end - 1);
  if (lastDot >= start) {
    const secondLastDot =
      lastDot > start ? domain.lastIndexOf('.', lastDot - 1) : -1;
    if (secondLastDot >= start) {
      const topLevelLen = end - lastDot - 1;
      const secondLevelLen = lastDot - secondLastDot - 1;
      // Check for country-code top level domain (e.g. .co.uk, .com.br, .ne.jp)
      if (
        topLevelLen === 2 &&
        (secondLevelLen === 2 ||
          (secondLevelLen >= 3 &&
            secondLevelLen <= 6 &&
            SECOND_LEVEL_DOMAINS.has(domain.slice(secondLastDot + 1, lastDot))))
      ) {
        const thirdLastDot =
          secondLastDot > start
            ? domain.lastIndexOf('.', secondLastDot - 1)
            : -1;
        sliceStart = thirdLastDot >= start ? thirdLastDot + 1 : start;
      } else {
        sliceStart = secondLastDot + 1;
      }
    }
  }

  if (!eDot || end + 1 === domain.length) {
    return sliceStart === 0 ? domain : domain.slice(sliceStart);
  }
  return `${domain.slice(sliceStart, end)}.`;
};

/**
 * This fetches all (first party) cookies for a given tab domain
 * @param state The webextension state
 * @param tab The tab to fetch all (first party) cookies for.
 */
export const getAllCookiesForDomain = async (
  state: SettingsAndCache,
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
  // Every getAll below passes partitionKey: {} so partitioned cookies
  // (Chrome CHIPS, Firefox Total Cookie Protection) are included.

  if (hostname.startsWith('file:')) {
    const allCookies =
      (await browser.cookies.getAll(
        returnOptionalCookieAPIAttributes(state, {
          partitionKey: {},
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
            partitionKey: {},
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
          partitionKey: {},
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
  const plainHost = extractPlainHttpHostname(urlToGetHostName);
  if (plainHost !== undefined) {
    return stripWwwPrefix(plainHost);
  }
  try {
    const hostname = stripWwwPrefix(new URL(urlToGetHostName).hostname);
    // Remove enclosing [ ] from IPv6 for ipaddr parsing
    if (hostname.startsWith('[') && hostname.endsWith(']')) {
      return hostname.slice(1, -1);
    }
    return hostname;
  } catch {
    return '';
  }
};

// Matching every cookie against every expression is the hot spot of a cleanup.
// Redux never changes a list array in place, so the index compiled for a list
// stays valid for as long as that array is in use.
interface FallbackRule {
  index: number;
  regExp: RegExp;
}

interface CompiledList {
  exact: Map<string, number | number[]>;
  suffix: Map<string, number | number[]>;
  fallbacks: FallbackRule[];
  ipEntries: number[];
  ipMatches: Map<string, Expression | undefined>;
  searchRegExps?: Map<number, RegExp | null>;
}

interface CompiledSearchQuery {
  inputTrim: string;
  inputLower: string;
  queryRegExp: RegExp | undefined;
}

const compiledLists = new WeakMap<ReadonlyArray<Expression>, CompiledList>();
const MAX_CACHED_MATCHES = 1000;

/**
 * The form of an expression that can match a hostname from getHostname().
 * People also type "Example.com", "www.example.com", "münchen.de" or paste a
 * whole URL. None of those equals a hostname, so the site would lose its cookies
 * while it looks protected. Regular expressions, files and CIDR ranges stay as is.
 */
export const normalizeExpression = (
  expression: Expression['expression'],
): string => {
  const trimmed = expression.trim();
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('file:') ||
    trimmed.startsWith('_Default:') ||
    (mayBeIP(trimmed) &&
      (ipaddr.isValid(trimmed) || ipaddr.isValidCIDR(trimmed)))
  )
    return trimmed;
  const host = trimmed
    .toLowerCase()
    .replace(/^[a-z*][a-z0-9+.*-]*:\/\//, '')
    .replace(/[/?#].*$/, '');
  const isWildcard = host.startsWith('*.');
  const name = isWildcard ? host.slice(2) : host;
  if (name.includes('*')) return host;
  // The URL parser drops the port and converts to punycode, as it did for hostnames.
  if (isWildcard && URL.canParse(`http://${name}`))
    return `*.${new URL(`http://${name}`).hostname}`;
  return getHostname(`http://${name}`) || host;
};

const isFallbackPattern = (trimmed: string): boolean =>
  (trimmed.startsWith('/') && trimmed.endsWith('/')) ||
  trimmed.startsWith('file:') ||
  (trimmed.startsWith('*.') ? trimmed.includes('*', 2) : trimmed.includes('*'));

const addIndex = (
  map: Map<string, number | number[]>,
  key: string,
  index: number,
): void => {
  const existing = map.get(key);
  if (existing === undefined) {
    map.set(key, index);
  } else if (typeof existing === 'number') {
    map.set(key, [existing, index]);
  } else {
    existing.push(index);
  }
};

const firstIndex = (entry: number | number[] | undefined): number =>
  entry === undefined ? Infinity : typeof entry === 'number' ? entry : entry[0];

const pushIndices = (
  out: number[],
  entry: number | number[] | undefined,
): void => {
  if (entry === undefined) return;
  if (typeof entry === 'number') {
    out.push(entry);
  } else {
    for (let i = 0; i < entry.length; i++) {
      out.push(entry[i]);
    }
  }
};

const compiledList = (list: ReadonlyArray<Expression>): CompiledList => {
  let compiled = compiledLists.get(list);
  if (!compiled) {
    const exact = new Map<string, number | number[]>();
    const suffix = new Map<string, number | number[]>();
    const fallbacks: FallbackRule[] = [];
    const ipEntries: number[] = [];
    for (let i = 0; i < list.length; i++) {
      const raw = list[i].expression;
      if (mayBeIP(raw)) ipEntries.push(i);
      const pattern = normalizeExpression(raw);
      if (isFallbackPattern(pattern)) {
        try {
          fallbacks.push({
            index: i,
            regExp: new RegExp(globExpressionToRegExp(pattern)),
          });
        } catch {
          // Invalid raw /regex/ never matches in non-search mode.
        }
      } else if (pattern.startsWith('*.')) {
        addIndex(suffix, pattern.slice(2), i);
      } else {
        addIndex(exact, pattern, i);
      }
    }
    compiled = {
      exact,
      suffix,
      fallbacks,
      ipEntries,
      ipMatches: new Map(),
    };
    compiledLists.set(list, compiled);
  }
  return compiled;
};

const parseInputIP = (input: string): ipaddr.IPv4 | ipaddr.IPv6 | undefined => {
  // Check if input is a valid IP Address (IPv4 or IPv6) (non-CIDR)
  // This takes care of IPv4-mapped IPv6 address (converts to IPv4 counterpart)
  let iip =
    mayBeIP(input) && ipaddr.isValid(input) ? ipaddr.process(input) : undefined;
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

const findFirstMatch = (
  list: ReadonlyArray<Expression>,
  compiled: CompiledList,
  hostname: string,
  iip: ipaddr.IPv4 | ipaddr.IPv6 | undefined,
): Expression | undefined => {
  let best = firstIndex(compiled.exact.get(hostname));
  if (best > 0 && compiled.suffix.size > 0) {
    let pos = 0;
    while (true) {
      const part = pos === 0 ? hostname : hostname.slice(pos);
      const idx = firstIndex(compiled.suffix.get(part));
      if (idx < best) best = idx;
      const dot = hostname.indexOf('.', pos);
      if (dot === -1) break;
      pos = dot + 1;
    }
  }
  for (let i = 0; i < compiled.fallbacks.length; i++) {
    const fb = compiled.fallbacks[i];
    if (fb.index >= best) break;
    if (fb.regExp.test(hostname)) {
      best = fb.index;
      break;
    }
  }
  if (iip) {
    for (let i = 0; i < compiled.ipEntries.length; i++) {
      const idx = compiled.ipEntries[i];
      if (idx >= best) break;
      if (matchIPInExpression(list[idx].expression, iip) === true) {
        best = idx;
        break;
      }
    }
  }
  return best === Infinity ? undefined : list[best];
};

const findAllMatches = (
  list: ReadonlyArray<Expression>,
  compiled: CompiledList,
  input: string,
): ReadonlyArray<Expression> => {
  const matchedIndices: number[] = [];
  pushIndices(matchedIndices, compiled.exact.get(input));
  if (compiled.suffix.size > 0) {
    let pos = 0;
    while (true) {
      const part = pos === 0 ? input : input.slice(pos);
      pushIndices(matchedIndices, compiled.suffix.get(part));
      const dot = input.indexOf('.', pos);
      if (dot === -1) break;
      pos = dot + 1;
    }
  }
  for (let i = 0; i < compiled.fallbacks.length; i++) {
    const fb = compiled.fallbacks[i];
    if (fb.regExp.test(input)) {
      matchedIndices.push(fb.index);
    }
  }
  const iip = compiled.ipEntries.length > 0 ? parseInputIP(input) : undefined;
  if (iip) {
    for (let i = 0; i < compiled.ipEntries.length; i++) {
      const idx = compiled.ipEntries[i];
      if (matchIPInExpression(list[idx].expression, iip) === true) {
        matchedIndices.push(idx);
      }
    }
  }
  if (matchedIndices.length === 0) return [];
  if (matchedIndices.length === 1) return [list[matchedIndices[0]]];
  matchedIndices.sort((a, b) => a - b);
  const result: Expression[] = [];
  let prev = -1;
  for (let i = 0; i < matchedIndices.length; i++) {
    const idx = matchedIndices[i];
    if (idx !== prev) {
      result.push(list[idx]);
      prev = idx;
    }
  }
  return result;
};

const endsWithDotSuffix = (input: string, suffix: string): boolean =>
  input.length > suffix.length &&
  input.charCodeAt(input.length - suffix.length - 1) === 46 &&
  input.endsWith(suffix);

const compileSearchQuery = (input: string): CompiledSearchQuery => {
  const inputTrim = input.trim();
  const inputLower = inputTrim.toLowerCase();
  const isRawRegex = inputTrim.startsWith('/') && inputTrim.endsWith('/');
  let queryRegExp: RegExp | undefined;
  // Plain literal queries only produce ^escaped$ and ^escaped, which are
  // already covered by the case-insensitive substring check.
  if (isRawRegex || inputTrim.startsWith('file:') || inputTrim.includes('*')) {
    try {
      const inputPattern = globExpressionToRegExp(inputTrim);
      // For non-raw globs, globExpressionToRegExp always ends with '$';
      // dropping '$' matches both the full pattern and any prefix match.
      const pattern = isRawRegex ? inputPattern : inputPattern.slice(0, -1);
      queryRegExp = new RegExp(pattern, 'i');
    } catch {
      queryRegExp = undefined;
    }
  }
  return { inputTrim, inputLower, queryRegExp };
};

const compileSearchRegExp = (exp: string): RegExp | null => {
  try {
    return new RegExp(globExpressionToRegExp(exp), 'i');
  } catch {
    return null;
  }
};

const getSearchRegExp = (
  exp: string,
  compiled?: CompiledList,
  index?: number,
): RegExp | null => {
  if (!compiled || index === undefined) return compileSearchRegExp(exp);
  let cache = compiled.searchRegExps;
  if (!cache) {
    cache = new Map();
    compiled.searchRegExps = cache;
  }
  const cached = cache.get(index);
  if (cached !== undefined) return cached;
  const regExp = compileSearchRegExp(exp);
  cache.set(index, regExp);
  return regExp;
};

const matchSearchExpression = (
  exp: Expression['expression'],
  query: CompiledSearchQuery,
  compiled?: CompiledList,
  index?: number,
): boolean => {
  const trimmed = exp.trim();
  if (isFallbackPattern(trimmed)) {
    const expRegExp = getSearchRegExp(exp, compiled, index);
    if (!expRegExp) return false;
    if (expRegExp.test(query.inputTrim)) return true;
  } else if (trimmed.startsWith('*.')) {
    const bodyLower = trimmed.slice(2).toLowerCase();
    if (endsWithDotSuffix(query.inputLower, bodyLower)) return true;
  }
  if (exp.toLowerCase().includes(query.inputLower)) return true;
  return query.queryRegExp ? query.queryRegExp.test(exp) : false;
};

const searchExpressions = (
  list: ReadonlyArray<Expression>,
  input: string,
): ReadonlyArray<Expression> => {
  const compiled = compiledList(list);
  const iip = compiled.ipEntries.length > 0 ? parseInputIP(input) : undefined;
  const query = compileSearchQuery(input);
  return list.filter((expression, index) => {
    const exp = expression.expression;
    if (iip && mayBeIP(exp)) {
      const ipResult = matchIPInExpression(exp, iip);
      if (ipResult !== undefined) return ipResult;
    }
    return matchSearchExpression(exp, query, compiled, index);
  });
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
  if (search) return searchExpressions(expressions, input);
  return findAllMatches(expressions, compiledList(expressions), input);
};

/**
 * Attempts to match an expression string in a variety of ways.
 * @param exp  string - The expression/domain string
 * @param input  string - The string to search for
 */
export const getSearchResults = (
  exp: Expression['expression'],
  input: string,
): boolean => matchSearchExpression(exp, compileSearchQuery(input));

/**
 * Gets the value of the setting
 */
export const getSetting = (
  state: Pick<State, 'settings'>,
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
    (mayBeIP(hostname) && ipaddr.IPv4.isValidFourPartDecimal(hostname)) ||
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
  return (
    URL.startsWith('http:') ||
    URL.startsWith('https:') ||
    URL.startsWith('file:')
  );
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

// The probe below returns every cookie in Firefox, so its answer is reused for a minute.
const FPI_CACHE_TTL_MS = 60_000;
let fpiCache: { value: boolean; expiresAt: number } | undefined;
let fpiProbe: Promise<boolean> | undefined;

export const clearFirstPartyIsolateCache = (): void => {
  fpiCache = undefined;
  fpiProbe = undefined;
};

/**
 * Test for FirstPartyIsolation (Firefox).
 * Workaround for not needing Firefox 'Privacy' permission.
 */
export const isFirstPartyIsolate = async (
  cache?: CacheMap,
): Promise<boolean> => {
  // Chrome has no first party isolation; skip the probe call there.
  // An unknown browser is still probed.
  if (cache && isChrome(cache)) return false;
  if (fpiCache && Date.now() < fpiCache.expiresAt) return fpiCache.value;
  if (!fpiProbe) {
    const probe = browser.cookies
      .getAll({ domain: '' })
      .then(
        // No error = most likely not enabled.
        () => false,
        // With first party isolation on, the call fails asking for firstPartyDomain.
        (e: unknown) =>
          String(e instanceof Error ? e.message : e).includes(
            'firstPartyDomain',
          ),
      )
      .then((value) => {
        if (fpiProbe === probe) {
          fpiCache = { value, expiresAt: Date.now() + FPI_CACHE_TTL_MS };
          fpiProbe = undefined;
        }
        return value;
      });
    fpiProbe = probe;
  }
  return fpiProbe;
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
  if (mayBeIP(exp) && ipaddr.isValid(exp)) {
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
    if (mayBeIP(cidrNotation[0]) && ipaddr.isValid(cidrNotation[0])) {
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
  let d = domain.trim();
  if (d === '') return [];
  const isChromeBrowser = bName === browserName.Chrome;
  if (mayBeIP(d)) {
    if (ipaddr.IPv4.isValidFourPartDecimal(d)) {
      return isChromeBrowser ? [`http://${d}`, `https://${d}`] : [d];
    }
    if (d.includes(':') && ipaddr.IPv6.isValid(d)) {
      const bracketed = `[${d}]`;
      return isChromeBrowser
        ? [`http://${bracketed}`, `https://${bracketed}`]
        : [bracketed];
    }
  }

  // Most likely not an IPv4 or IPv6 address. Presuming domain.
  if (d.startsWith('.')) {
    // dot at beginning.  .sub.doma.in(.)
    d = d.slice(1);
  }

  // at this point it should be all unison - sub.doma.in(.)
  if (isChromeBrowser) {
    return WWW_PREFIX_RE.test(d)
      ? [`http://${d}`, `https://${d}`]
      : [`http://${d}`, `https://${d}`, `http://www.${d}`, `https://www.${d}`];
  }

  return WWW_PREFIX_RE.test(d)
    ? [d, `.${d}`]
    : [d, `.${d}`, `www.${d}`, `.www.${d}`];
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
  const compiled = compiledList(expressions);
  const iip =
    compiled.ipEntries.length > 0 ? parseInputIP(hostname) : undefined;
  if (iip) {
    const { ipMatches } = compiled;
    if (ipMatches.has(hostname)) return ipMatches.get(hostname);
    const matched = findFirstMatch(expressions, compiled, hostname, iip);
    if (ipMatches.size >= MAX_CACHED_MATCHES) {
      ipMatches.delete(ipMatches.keys().next().value as string);
    }
    ipMatches.set(hostname, matched);
    return matched;
  }
  return findFirstMatch(expressions, compiled, hostname, undefined);
};

/**
 * Return optional attributes for the Cookie API calls
 */
export const returnOptionalCookieAPIAttributes = (
  state: Pick<State, 'cache'>,
  cookieAPIAttributes: Partial<CookiePropertiesCleanup> & {
    [x: string]: any;
  },
): Partial<CookiePropertiesCleanup> => {
  const { firstPartyDomain, partitionKey, ...result } = cookieAPIAttributes;
  // Browsers reject an explicit undefined partitionKey.
  if (partitionKey !== undefined) {
    result.partitionKey = partitionKey;
  }
  // Firefox needs firstPartyDomain in every call (undefined means none);
  // other browsers reject it.
  if (isFirefox(state.cache)) {
    result.firstPartyDomain = firstPartyDomain;
  }
  return result;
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
  // An empty regular expression would match, and so keep, every site.
  if (inputTrim === '//') return browser.i18n.getMessage('inputErrorEmpty');
  if (
    inputTrim.length > 1 &&
    inputTrim.startsWith('/') &&
    inputTrim.endsWith('/')
  ) {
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
