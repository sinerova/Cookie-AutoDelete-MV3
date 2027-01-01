// SPDX-License-Identifier: MIT
import type {
  ActivityLog,
  CleanedCookie,
  CleanupOptions,
  Expression,
  PreparedCookie,
  ReasonClean,
  ReasonKeep,
  SiteDataType,
  State,
} from '../types';
import { isChrome } from './browser';
import {
  expireCookie,
  getCookies,
  getTabStoreId,
  MARKER_COOKIE,
  prepareCookie,
  removeCookie,
} from './cookies';
import {
  cleanupDomains,
  extractMainDomain,
  getHostname,
  isWebpage,
  trimDot,
} from './domains';
import { matchExpression } from './lists';
import { debugLog, logError } from './log';
import { notifyError } from './notifications';
import {
  enabledSiteDataTypes,
  isCleanedPerContainer,
  removeDataOfSites,
  SITE_DATA_TYPES,
} from './siteData';
import {
  forgetCleanedSites,
  getVisitedSites,
  rememberOpenTabs,
  type VisitedSite,
} from './visitedSites';

/** The main domains that are open, per cookie store. */
type OpenDomains = ReadonlyMap<string, ReadonlySet<string>>;

/** What a cleanup does with a cookie. What it does with the site data is decided apart. */
type Decision = { expression: Expression | undefined } & (
  { clean: true; reason: ReasonClean } | { clean: false; reason: ReasonKeep }
);

/** Site data to remove: of a cookie's domain, or of a visited site, which may have no cookie. */
type Target = { storeId: string; types: readonly SiteDataType[] } & (
  | { kind: 'cookie'; domain: string }
  | { kind: 'visitedSite'; site: VisitedSite }
);

const PRIVATE_STORES = ['firefox-private', '1'];

const getOpenDomains = async (
  state: State,
  ignoreOpenTabs: boolean,
): Promise<OpenDomains> => {
  const open = new Map<string, Set<string>>();
  if (ignoreOpenTabs) return open;
  const cleansDiscarded = state.settings.discardedCleanup;
  // Every kind of window counts: login popups and installed web apps are open sites too.
  for (const tab of await browser.tabs.query({})) {
    if (!isWebpage(tab.url) || (cleansDiscarded && tab.discarded)) continue;
    const storeId = getTabStoreId(tab);
    const domains = open.get(storeId) ?? new Set();
    open.set(storeId, domains.add(extractMainDomain(getHostname(tab.url))));
  }
  return open;
};

const isGrey = ({ listType }: Expression): boolean => listType === 'GREY';

const isExpired = ({ expirationDate }: PreparedCookie): boolean =>
  expirationDate !== undefined && expirationDate < Date.now() / 1000;

/**
 * Whether a marker cookie can go. It stands for site data, and is of no use once
 * that is cleaned.
 */
const isMarkerUsed = (rule: Expression, isGreyRestart: boolean): boolean =>
  !isGrey(rule) || siteDataToClean(rule, isGreyRestart).length > 0;

/** Why to clean a cookie that an expression covers, if at all. */
const getListedReason = (
  rule: Expression,
  name: string,
  isGreyRestart: boolean,
): ReasonClean | undefined => {
  if (name === MARKER_COOKIE)
    return isMarkerUsed(rule, isGreyRestart)
      ? 'reasonCADSiteDataCookie'
      : undefined;
  const keepsAll = rule.cleanAllCookies !== false;
  const isNameKept = rule.cookieNames?.includes(name) ?? true;
  if (isGreyRestart && (keepsAll || !isNameKept)) return 'reasonCleanGreyList';
  return keepsAll || isNameKept ? undefined : 'reasonCleanCookieName';
};

/** The site whose pages a cookie works on. A partitioned one is embedded in another. */
const getSiteOfUse = ({ mainDomain, partitionKey }: PreparedCookie): string =>
  partitionKey?.topLevelSite
    ? extractMainDomain(getHostname(partitionKey.topLevelSite))
    : mainDomain;

/** The same with first-party isolation: "shop.com", "(https,shop.com)" or with a port. */
const getFirstParty = ({ firstPartyDomain = '' }: PreparedCookie): string =>
  extractMainDomain(firstPartyDomain.replace(/^\(\w+,|(,\d+)?\)$/g, ''));

/** Why to clean a cookie of a site that is not open, if at all. */
const getReason = (
  { settings }: State,
  cookie: PreparedCookie,
  rule: Expression | undefined,
  greyCleanup: boolean,
): ReasonClean | undefined => {
  if (settings.cleanExpiredCookies && isExpired(cookie))
    return greyCleanup
      ? 'reasonCleanCookieExpiredRestart'
      : 'reasonCleanCookieExpired';
  if (!rule)
    return greyCleanup ? 'reasonCleanStartupNoList' : 'reasonCleanNoList';
  return getListedReason(rule, cookie.name, greyCleanup && isGrey(rule));
};

/** Decides about a cookie. */
const decide = (
  state: State,
  cookie: PreparedCookie,
  greyCleanup: boolean,
  open: OpenDomains,
): Decision => {
  const { hostname, storeId } = cookie;
  const expression = matchExpression(state, storeId, hostname);
  const openSites = open.get(storeId);
  if (
    openSites?.has(getSiteOfUse(cookie)) ||
    openSites?.has(getFirstParty(cookie))
  )
    return { clean: false, expression, reason: 'reasonKeepOpenTab' };
  const reason = getReason(state, cookie, expression, greyCleanup);
  return reason
    ? { clean: true, expression, reason }
    : { clean: false, expression, reason: 'reasonKeep' };
};

/**
 * The types of site data to remove for a site that is not open. An expression says
 * which types to clean, also where it keeps the cookies.
 */
const siteDataToClean = (
  expression: Expression | undefined,
  isGreyRestart: boolean,
): readonly SiteDataType[] =>
  !expression || (isGreyRestart && isGrey(expression))
    ? SITE_DATA_TYPES
    : (expression.cleanSiteData ?? []);

/** What cookies have in common that a browser may mix up when it removes one. */
const getNameOnSite = ({ mainDomain, name }: PreparedCookie): string =>
  `${mainDomain} ${name}`;

/** Removes the cookies. Returns those that were removed, and reports a failure. */
const removeCookies = async (
  state: State,
  cookies: CleanedCookie[],
  kept: PreparedCookie[],
): Promise<CleanedCookie[]> => {
  const keptNames = new Set(kept.map(getNameOnSite));
  const results = await Promise.allSettled(
    cookies.map(({ cookie }) =>
      keptNames.has(getNameOnSite(cookie))
        ? expireCookie(cookie)
        : removeCookie(cookie),
    ),
  );
  const errors = results.flatMap((r) =>
    r.status === 'rejected' ? [r.reason as unknown] : [],
  );
  if (errors.length > 0) {
    logError(
      `${errors.length} of ${cookies.length} cookies could not be removed`,
      errors[0],
    );
    notifyError(state, errors[0]);
  }
  return cookies.filter((_, i) => {
    const result = results[i];
    return result?.status === 'fulfilled' && result.value;
  });
};

/** Cleans the cookies of one store. Returns what was removed, and its site data to remove. */
const cleanStore = async (
  state: State,
  storeId: string,
  greyCleanup: boolean,
  open: OpenDomains,
): Promise<{ removed: CleanedCookie[]; targets: Target[] }> => {
  const found = await getCookies(storeId).catch((e: unknown) => {
    logError(`Could not read the cookies of ${storeId}`, e);
    return [];
  });
  const decisions = found
    .map(prepareCookie)
    .filter(({ hostname }) => hostname !== '')
    .map((cookie) => ({
      cookie,
      ...decide(state, cookie, greyCleanup, open),
    }));
  debugLog(state, `Cleanup of the cookies in ${storeId}`, () => decisions);
  const removed = await removeCookies(
    state,
    decisions.flatMap(({ clean, cookie, expression, reason }) =>
      clean ? [{ cookie, expression, reason }] : [],
    ),
    decisions.flatMap(({ clean, cookie }) => (clean ? [] : [cookie])),
  );
  const targets = decisions
    // A cookie of a local file has no domain. A site can be open while a cookie it
    // set on another page is not in use, and then its site data stays.
    .filter(
      ({ cookie, reason }) =>
        reason !== 'reasonKeepOpenTab' &&
        cookie.domain.trim() !== '' &&
        !open.get(storeId)?.has(cookie.mainDomain),
    )
    .map<Target>(({ clean, cookie, expression }) => ({
      domain: cookie.domain,
      kind: 'cookie',
      storeId,
      types: siteDataToClean(expression, clean && greyCleanup),
    }));
  return {
    removed: removed.filter(({ cookie }) => cookie.name !== MARKER_COOKIE),
    targets,
  };
};

const visitedSiteTargets = (
  state: State,
  sites: VisitedSite[],
  greyCleanup: boolean,
  open: OpenDomains,
): Target[] =>
  sites.flatMap<Target>((site) => {
    const { cleanedTypes, origin, storeId } = site;
    const hostname = getHostname(origin);
    const isOpen = open.get(storeId)?.has(extractMainDomain(hostname));
    if (isOpen || PRIVATE_STORES.includes(storeId)) return [];
    const expression = matchExpression(state, storeId, hostname);
    // Nothing new of the other types since the last cleanup.
    const types = siteDataToClean(expression, greyCleanup).filter(
      (type) => !cleanedTypes.includes(type),
    );
    return [{ kind: 'visitedSite', site, storeId, types }];
  });

/** Removes one type of site data of all targets. Returns the domains that were cleaned. */
const cleanSiteData = async (
  state: State,
  type: SiteDataType,
  targets: Target[],
): Promise<string[]> => {
  // One request per container where the browser can, otherwise one for all.
  const groups = new Map<string | undefined, Target[]>();
  for (const target of targets) {
    if (!target.types.includes(type)) continue;
    const container = isCleanedPerContainer(type) ? target.storeId : undefined;
    const group = groups.get(container);
    if (group) group.push(target);
    else groups.set(container, [target]);
  }
  const cleaned = await Promise.all(
    [...groups].map(async ([container, group]) => {
      const domains = new Set<string>();
      // A cookie domain has no port, but the origin of a visited site can.
      const origins = new Set<string>();
      for (const target of group) {
        if (target.kind === 'cookie') {
          domains.add(target.domain);
          continue;
        }
        const { host, hostname, origin } = new URL(target.site.origin);
        domains.add(hostname);
        origins.add(isChrome() ? origin : host);
      }
      const sites = [
        ...new Set([...domains].flatMap(cleanupDomains)),
        ...origins,
      ];
      if (
        !(await removeDataOfSites(state, type, [...new Set(sites)], container))
      )
        return [];
      for (const target of group) {
        if (target.kind === 'visitedSite') target.site.cleanedTypes.push(type);
      }
      return [...domains].map(trimDot);
    }),
  );
  return [...new Set(cleaned.flat())];
};

const getStoreIds = async (containers: boolean): Promise<Set<string>> => {
  const [regular, incognito] = isChrome()
    ? ['0', '1']
    : ['firefox-default', 'firefox-private'];
  const [hasIncognito, identities, stores] = await Promise.all([
    browser.extension.isAllowedIncognitoAccess(),
    containers ? browser.contextualIdentities.query({}) : [],
    browser.cookies.getAllCookieStores(),
  ]);
  return new Set([
    regular,
    ...(hasIncognito ? [incognito] : []),
    ...identities.map(({ cookieStoreId }) => cookieStoreId),
    ...stores
      .map(({ id }) => id)
      .filter((id) => containers || !id.startsWith('firefox-container')),
  ]);
};

/** Cleans cookies and site data. Returns the log entry, and the names of the sites that lost cookies. */
export const runCleanup = async (
  state: State,
  { greyCleanup, ignoreOpenTabs }: CleanupOptions,
): Promise<{ log: Required<ActivityLog>; sites: string[] }> => {
  const containers = state.settings.contextualIdentities;
  // Before the open tabs, so a page that opens in between is not taken for closed.
  const visitedSites = getVisitedSites();
  const [open, storeIds] = await Promise.all([
    getOpenDomains(state, ignoreOpenTabs),
    getStoreIds(containers),
  ]);
  const sites = new Set<string>();
  const targets = visitedSiteTargets(
    state,
    visitedSites.filter(({ storeId }) => storeIds.has(storeId)),
    greyCleanup,
    open,
  );
  const stores = await Promise.all(
    [...storeIds].map(async (id) => ({
      id,
      ...(await cleanStore(state, id, greyCleanup, open)),
    })),
  );
  const storeLog: Record<string, CleanedCookie[]> = {};
  for (const { id, removed, targets: ofStore } of stores) {
    // Nothing about private windows is logged, and the browser clears their site data.
    if (PRIVATE_STORES.includes(id)) continue;
    targets.push(...ofStore);
    if (removed.length > 0) storeLog[id] = removed;
    for (const { cookie } of removed) {
      const container = containers
        ? ` (${state.containerNames[id] ?? id})`
        : '';
      sites.add(`${cookie.hostname}${container}`);
    }
  }
  const enabledTypes = enabledSiteDataTypes(state);
  const cleanedSiteData = await Promise.all(
    SITE_DATA_TYPES.map(async (type) => {
      const isEnabled = enabledTypes.includes(type);
      const domains = isEnabled
        ? await cleanSiteData(state, type, targets)
        : [];
      return [type, domains] as const;
    }),
  );
  await forgetCleanedSites(state, storeIds);
  // These pages are still open and can store more.
  if (ignoreOpenTabs) await rememberOpenTabs(state);
  const log = {
    browsingDataCleanup: Object.fromEntries(cleanedSiteData) as Record<
      SiteDataType,
      string[]
    >,
    // Identifies the entry, so it needs the milliseconds.
    dateTime: new Date().toISOString(),
    recentlyCleaned: stores.reduce((n, { removed }) => n + removed.length, 0),
    siteDataCleaned: cleanedSiteData.some(([, domains]) => domains.length > 0),
    storeIds: storeLog,
  };
  return { log, sites: [...sites] };
};
