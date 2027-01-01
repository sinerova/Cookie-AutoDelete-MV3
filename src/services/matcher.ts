// SPDX-License-Identifier: MIT
import ipaddr from 'ipaddr.js';
import type { Expression } from '../types';
import { getHostname, isIP } from './domains';

/** All that matters here of an expression. */
type Rule = Pick<Expression, 'expression'>;
type IP = ipaddr.IPv4 | ipaddr.IPv6;
type Matches = (host: string, ip: IP | undefined) => boolean;

interface CompiledRules {
  /** Host => the indexes of the rules for just that host. */
  exact: Map<string, number[]>;
  /** Domain => the indexes of the *.domain rules. */
  suffix: Map<string, number[]>;
  /** Regular expressions, other wildcards, files and IP ranges, in list order. */
  others: { index: number; matches: Matches }[];
}

// A cleanup matches every cookie against the rules. The store never changes a
// list in place, so what is compiled for it stays valid.
const compiledRules = new WeakMap<readonly Rule[], CompiledRules>();

const mayBeIP = (text: string): boolean => /^\d|:/.test(text);

const parseRange = (text: string): [IP, number] | undefined => {
  if (!mayBeIP(text)) return undefined;
  if (ipaddr.isValidCIDR(text)) return ipaddr.parseCIDR(text);
  if (!ipaddr.isValid(text)) return undefined;
  const ip = ipaddr.process(text);
  return [ip, ip.kind() === 'ipv4' ? 32 : 128];
};

const toV6 = (ip: IP): ipaddr.IPv6 =>
  ip instanceof ipaddr.IPv4 ? ip.toIPv4MappedAddress() : ip;

const isInRange = (ip: IP, [range, bits]: [IP, number]): boolean =>
  ip.kind() === range.kind() &&
  toV6(ip).match(toV6(range), range.kind() === 'ipv4' ? bits + 96 : bits);

const parseHostIP = (host: string): IP | undefined =>
  isIP(host) ? ipaddr.process(host) : undefined;

/**
 * The form of an expression that can match a host from getHostname(). People also
 * type "Example.com", "www.example.com", "münchen.de" or paste a whole URL. None of
 * those equals a host, so the site would lose its cookies while it looks protected.
 */
export const normalizeExpression = (expression: string): string => {
  const trimmed = expression.trim();
  if (/^(\/|file:|_Default:)/.test(trimmed) || parseRange(trimmed))
    return trimmed;
  const host = trimmed
    .toLowerCase()
    .replace(/^[a-z*][a-z0-9+.*-]*:\/\//, '')
    .replace(/[/?#].*$/, '');
  const isWildcard = host.startsWith('*.');
  const name = isWildcard ? host.slice(2) : host;
  if (name.includes('*')) return host;
  // The URL parser drops the port and converts to punycode, as it did for hosts.
  if (isWildcard && URL.canParse(`http://${name}`))
    return `*.${new URL(`http://${name}`).hostname}`;
  return getHostname(`http://${name}`) || host;
};

/** An expression as a regular expression. Throws if it is an invalid one. */
export const expressionToRegExp = (expression: string, flags = ''): RegExp => {
  const glob = expression.trim();
  if (/^\/.*\/$/.test(glob)) return new RegExp(glob.slice(1, -1), flags);
  const isWildcard = glob.startsWith('*.');
  let body = isWildcard ? glob.slice(2) : glob;
  // localFileToRegex() has already escaped a file path.
  if (glob.startsWith('file:')) body = body.replace(/\\(\W)/g, '$1');
  const pattern = body
    .replace(/[.+?^${}()|[\]\\/]/g, '\\$&')
    .replaceAll('*', '.*');
  return new RegExp(`${isWildcard ? '(^|\\.)' : '^'}${pattern}$`, flags);
};

const compileOther = (pattern: string): Matches | undefined => {
  const range = parseRange(pattern);
  if (range) return (_host, ip) => ip !== undefined && isInRange(ip, range);
  if (!/^\/.*\/$|^file:|.\*|^\*(?!\.)/.test(pattern)) return undefined;
  try {
    const regExp = expressionToRegExp(pattern);
    return (host) => regExp.test(host);
  } catch {
    return () => false;
  }
};

const compile = (rules: readonly Rule[]): CompiledRules => {
  const cached = compiledRules.get(rules);
  if (cached) return cached;
  const exact = new Map<string, number[]>();
  const suffix = new Map<string, number[]>();
  const others: CompiledRules['others'] = [];
  rules.forEach(({ expression }, index) => {
    const pattern = normalizeExpression(expression);
    const matches = compileOther(pattern);
    if (matches) {
      others.push({ index, matches });
      return;
    }
    const isWildcard = pattern.startsWith('*.');
    const map = isWildcard ? suffix : exact;
    const key = isWildcard ? pattern.slice(2) : pattern;
    const indexes = map.get(key);
    if (indexes) indexes.push(index);
    else map.set(key, [index]);
  });
  const compiled = { exact, others, suffix };
  compiledRules.set(rules, compiled);
  return compiled;
};

/** The indexes of the exact and *.domain rules for a host. */
const lookUp = ({ exact, suffix }: CompiledRules, host: string): number[] => {
  const found = [...(exact.get(host) ?? [])];
  for (let start = 0; start >= 0;) {
    found.push(...(suffix.get(host.slice(start)) ?? []));
    const dot = host.indexOf('.', start);
    start = dot === -1 ? -1 : dot + 1;
  }
  return found;
};

/** The first rule of a list that matches a host. It decides. */
export const firstMatch = <T extends Rule>(
  rules: readonly T[],
  host: string,
): T | undefined => {
  if (rules.length === 0 || host === '') return undefined;
  const compiled = compile(rules);
  const indexed = Math.min(...lookUp(compiled, host));
  const ip = parseHostIP(host);
  const other = compiled.others.find(
    ({ index, matches }) => index > indexed || matches(host, ip),
  );
  return rules[Math.min(indexed, other?.index ?? Infinity)];
};

/** Every rule of a list that matches a host, in list order. */
export const allMatches = <T extends Rule>(
  rules: readonly T[],
  host: string,
): readonly T[] => {
  if (rules.length === 0 || host === '') return [];
  const compiled = compile(rules);
  const indexed = new Set(lookUp(compiled, host));
  const ip = parseHostIP(host);
  for (const { index, matches } of compiled.others) {
    if (matches(host, ip)) indexed.add(index);
  }
  return [...indexed].sort((a, b) => a - b).flatMap((i) => rules[i] ?? []);
};

const searchRegExps = new WeakMap<Rule, RegExp | null>();

const tryRegExp = (expression: string, flags: string): RegExp | null => {
  try {
    return expressionToRegExp(expression, flags);
  } catch {
    return null;
  }
};

const searchRegExp = (rule: Rule): RegExp | null => {
  let regExp = searchRegExps.get(rule);
  if (regExp === undefined) {
    regExp = tryRegExp(rule.expression, 'i');
    searchRegExps.set(rule, regExp);
  }
  return regExp;
};

/**
 * The rules to show for what is typed in the search box: those that contain it,
 * those that it matches as an expression, and those that match it as a host.
 */
export const searchExpressions = <T extends Rule>(
  rules: readonly T[],
  input: string,
): readonly T[] => {
  const query = input.trim();
  if (query === '') return rules;
  const text = query.toLowerCase();
  const ip = parseHostIP(query);
  const whole = tryRegExp(query, 'i');
  // Without the "$" at its end, an unfinished expression finds something too.
  const queryRegExp =
    whole && !query.startsWith('/')
      ? new RegExp(whole.source.slice(0, -1), 'i')
      : whole;
  return rules.filter((rule) => {
    const range = ip && parseRange(rule.expression);
    if (range) return isInRange(ip, range);
    return (
      rule.expression.toLowerCase().includes(text) ||
      queryRegExp?.test(rule.expression) === true ||
      searchRegExp(rule)?.test(query) === true
    );
  });
};
