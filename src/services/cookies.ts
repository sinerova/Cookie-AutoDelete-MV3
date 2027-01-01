// SPDX-License-Identifier: MIT
import ipaddr from 'ipaddr.js';
import type { PreparedCookie } from '../types';
import { isChrome } from './browser';
import { extractMainDomain, getHostname } from './domains';

/**
 * Up to version 4.2.1 a cookie with this name marked sites that had site data.
 * Some are still around. Keep them out of everything the user sees.
 */
export const MARKER_COOKIE = 'CookieAutoDeleteBrowsingDataCleanup';

/**
 * The cookie store of a tab. Chrome tabs do not say, and its cookies API then uses
 * the regular store, so an Incognito tab must always name its own.
 */
export const getTabStoreId = (
  tab: Pick<browser.tabs.Tab, 'cookieStoreId' | 'incognito'>,
): string => tab.cookieStoreId ?? (tab.incognito ? '1' : '0');

/**
 * The details of a call to the cookies API. Browsers reject an undefined
 * partitionKey. Firefox needs firstPartyDomain in every call (undefined means
 * none), and other browsers reject it.
 */
export const cookieDetails = <
  T extends {
    firstPartyDomain?: string | undefined;
    partitionKey?: browser.cookies.PartitionKey | undefined;
  },
>({
  firstPartyDomain,
  partitionKey,
  ...details
}: T) => ({
  ...details,
  ...(partitionKey && { partitionKey }),
  ...(!isChrome() && { firstPartyDomain }),
});

/** All cookies of a store, or those of a domain in it, partitioned ones included. */
export const getCookies = (
  storeId: string,
  details: { domain?: string; firstPartyDomain?: string } = {},
): Promise<browser.cookies.Cookie[]> =>
  browser.cookies.getAll(
    cookieDetails({ ...details, partitionKey: {}, storeId }),
  );

/** The URL that a cookie belongs to. */
const cookieUrl = ({
  domain,
  path,
  secure,
}: browser.cookies.Cookie): string => {
  const name = domain.trim();
  if (name === '' && path.trim() !== '') return `file://${path}`;
  const host = ipaddr.IPv6.isValid(name)
    ? `[${name}]`
    : name.replace(/^\./, '');
  return `http${secure ? 's' : ''}://${host}${path}`;
};

export const prepareCookie = (
  cookie: browser.cookies.Cookie,
): PreparedCookie => {
  const preparedCookieDomain = cookieUrl(cookie);
  const hostname = preparedCookieDomain.startsWith('file:')
    ? preparedCookieDomain
    : getHostname(preparedCookieDomain);
  return {
    ...cookie,
    hostname,
    mainDomain: extractMainDomain(hostname),
    preparedCookieDomain,
  };
};

/** Returns whether the cookie was there to remove. */
const removeCookie = async (cookie: PreparedCookie): Promise<boolean> => {
  const { firstPartyDomain, name, partitionKey, storeId } = cookie;
  const removed = await browser.cookies.remove(
    cookieDetails({
      firstPartyDomain,
      name,
      partitionKey,
      storeId,
      url: cookie.preparedCookieDomain,
    }),
  );
  return (removed as unknown) !== null;
};

/**
 * Whether Firefox isolates cookies by first party. Finding out this way needs no
 * "privacy" permission: the call then fails, asking for a firstPartyDomain.
 */
const isFirstPartyIsolated = async (): Promise<boolean> => {
  if (isChrome()) return false;
  try {
    // Looking up one host that cannot exist is cheap.
    await browser.cookies.getAll({ domain: 'cad.invalid' });
    return false;
  } catch (e) {
    return String(e).includes('firstPartyDomain');
  }
};

/** The cookies of the page in a tab, without the extension's own. */
export const getCookiesOfTab = async (
  tab: Pick<browser.tabs.Tab, 'cookieStoreId' | 'incognito' | 'url'>,
): Promise<browser.cookies.Cookie[]> => {
  const domain = getHostname(tab.url);
  if (domain === '' || tab.url === undefined) return [];
  const storeId = getTabStoreId(tab);
  const find = async () => {
    if (domain.startsWith('file:')) {
      const directory = domain.slice('file://'.length);
      const cookies = await getCookies(storeId);
      return cookies.filter(
        (c) => c.domain === '' && `${c.path}/`.startsWith(`${directory}/`),
      );
    }
    if (!(await isFirstPartyIsolated())) return getCookies(storeId, { domain });
    const { port, protocol } = new URL(tab.url ?? '');
    const party = `${protocol.slice(0, -1)},${extractMainDomain(domain)}`;
    const parties = [extractMainDomain(domain), `(${party})`];
    if (port) parties.push(`(${party},${port})`);
    const found = await Promise.all(
      parties.map((firstPartyDomain) =>
        getCookies(storeId, { domain, firstPartyDomain }),
      ),
    );
    return found.flat();
  };
  return (await find()).filter(({ name }) => name !== MARKER_COOKIE);
};

/** Sets a cookie again that a cleanup removed. */
export const restoreCookie = async (cookie: PreparedCookie): Promise<void> => {
  const { domain, name } = cookie;
  // Browsers only accept the cookies of local files from the file itself.
  if (cookie.preparedCookieDomain.startsWith('file:')) return;
  const isForHostOnly = cookie.hostOnly || name.startsWith('__Host-');
  await browser.cookies.set(
    cookieDetails({
      ...(!isForHostOnly && { domain }),
      expirationDate: cookie.expirationDate,
      firstPartyDomain: cookie.firstPartyDomain,
      httpOnly: cookie.httpOnly,
      name,
      partitionKey: cookie.partitionKey,
      path: cookie.path,
      sameSite: cookie.sameSite,
      secure: cookie.secure,
      storeId: cookie.storeId,
      url: cookie.preparedCookieDomain,
      value: cookie.value,
    }),
  );
};

/**
 * Removes just this cookie, by letting it expire. removeCookie() can also, or only,
 * take one of the same name from a parent domain, as a page of the subdomain has both.
 */
const expireCookie = async (cookie: PreparedCookie): Promise<boolean> => {
  await restoreCookie({ ...cookie, expirationDate: 1, value: '' });
  return true;
};

/** Removes some of the cookies of a store. Says for each whether it was there. */
export const removeCookies = (
  cookies: readonly PreparedCookie[],
  all: readonly Pick<browser.cookies.Cookie, 'domain' | 'name'>[],
): Promise<PromiseSettledResult<boolean>[]> => {
  const withSubdomains = Map.groupBy(
    all.filter(({ domain }) => domain.startsWith('.')),
    ({ name }) => name,
  );
  return Promise.allSettled(
    cookies.map((cookie) => {
      const host = cookie.domain.replace(/^\.?/, '.');
      const hasNamesake = withSubdomains
        .get(cookie.name)
        ?.some(({ domain }) => host !== domain && host.endsWith(domain));
      return hasNamesake ? expireCookie(cookie) : removeCookie(cookie);
    }),
  );
};
