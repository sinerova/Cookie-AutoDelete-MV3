// SPDX-License-Identifier: MIT
import ipaddr from 'ipaddr.js';
import { isChrome } from './browser';
import { COUNTRY_SUFFIXES } from './countrySuffixes';

// https://en.wikipedia.org/wiki/Second-level_domain
const SECOND_LEVEL_DOMAINS =
  'biz com edu gov ltd mod net org police school'.split(' ');

/** Whether second.top is a public suffix, e.g. co.uk, com.br or ne.jp. */
const isCountrySuffix = (second: string, top: string): boolean => {
  if (top.length !== 2) return false;
  const suffixes = COUNTRY_SUFFIXES[top] ?? '';
  return (
    suffixes === '*' ||
    SECOND_LEVEL_DOMAINS.includes(second) ||
    suffixes.split(' ').includes(second)
  );
};

/** An IP address as the URL parser writes it, IPv6 without brackets. */
export const isIP = (host: string): boolean =>
  host.includes(':')
    ? ipaddr.IPv6.isValid(host)
    : /^\d/.test(host) && ipaddr.IPv4.isValidFourPartDecimal(host);

export const isWebpage = (url: string | undefined): url is string =>
  url !== undefined && /^(https?|file):/.test(url);

export const trimDot = (text: string): string => text.replace(/^\.+|\.+$/g, '');

/**
 * The host of a page, without "www.": https://www.example.com/a => example.com.
 * For a local file its directory: file:///home/a.html => file:///home.
 * Empty for internal pages, which have a host but are not a site.
 */
export const getHostname = (url: string | undefined): string => {
  if (!isWebpage(url) || !URL.canParse(url)) return '';
  if (url.startsWith('file:')) return url.slice(0, url.lastIndexOf('/'));
  return new URL(url).hostname
    .replace(/^www[a-z0-9]?\.(?=[^.]+\.)/, '')
    .replace(/^\[(.*)\]$/, '$1');
};

/** sub.sub.example.com => example.com. Files and IP addresses stay as they are. */
export const extractMainDomain = (host: string): string => {
  if (host.startsWith('file://') || isIP(host)) return host;
  const labels = trimDot(host).split('.');
  const [second = '', top = ''] = labels.slice(-2);
  const main = labels.slice(isCountrySuffix(second, top) ? -3 : -2).join('.');
  return host.endsWith('.') ? `${main}.` : main;
};

/** The sites to name when the site data of a cookie domain is removed. */
export const cleanupDomains = (domain: string): string[] => {
  // Chrome writes an IPv6 cookie domain in brackets.
  const bare = domain.trim().replace(/^\[(.*)\]$|^\./, '$1');
  if (bare === '') return [];
  const isAddress = isIP(bare);
  const host = bare.includes(':') ? `[${bare}]` : bare;
  const hosts =
    isAddress || /^www[0-9a-z]?\./i.test(host) ? [host] : [host, `www.${host}`];
  return hosts.flatMap((h) => {
    if (isChrome()) return [`http://${h}`, `https://${h}`];
    return isAddress ? [h] : [h, `.${h}`];
  });
};

/** Escapes a local file path for use in an expression. Anything else stays as it is. */
export const localFileToRegex = (host: string): string =>
  /^(file:|\/)/.test(host)
    ? host.replace(/[.*+\-?^${}()|[\]\\]/g, '\\$&')
    : host;
