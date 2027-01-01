// SPDX-License-Identifier: MIT
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { isFirefoxAndroid } from '../../services/browser';
import {
  getCookies,
  MARKER_COOKIE,
  prepareCookie,
} from '../../services/cookies';
import { getStoreIdOfList } from '../../services/lists';
import { logFailure } from '../../services/log';
import { firstMatch, normalizeExpression } from '../../services/matcher';
import { SITE_DATA_TYPES } from '../../services/siteData';
import type { Expression, SiteDataType } from '../../types';
import { useAppState, useSend } from '../store';
import { Checkbox } from './Checkbox';

/** The names of the cookies there are now that an expression covers. */
const findCookieNames = async (
  listId: string,
  text: string,
): Promise<string[]> => {
  const storeId = getStoreIdOfList(listId);
  const expression = normalizeExpression(text);
  if (expression.startsWith('file:')) {
    const path = new RegExp(expression.slice('file://'.length));
    const cookies = await getCookies(storeId);
    return cookies
      .filter((c) => c.domain === '' && path.test(c.path))
      .map(({ name }) => name);
  }
  // The browser can only look up a plain domain. Regular expressions, other
  // wildcards, IP ranges and IPv6 addresses need every cookie of the store.
  const domain = expression.replace(/^\*\./, '');
  const details = /[*/:]/.test(domain) ? {} : { domain };
  const cookies = await getCookies(storeId, details);
  // Decides like a cleanup does.
  const rules = [{ expression: text }];
  return cookies
    .filter((c) => firstMatch(rules, prepareCookie(c).hostname))
    .map(({ name }) => name);
};

const KEEP_TEXTS = {
  Cache: 'keepCache',
  IndexedDB: 'keepIndexedDB',
  LocalStorage: 'keepLocalstorage',
  ServiceWorkers: 'keepServiceWorkers',
} as const satisfies Record<SiteDataType, string>;

const toggle = <T,>(list: readonly T[], item: T): T[] =>
  list.includes(item) ? list.filter((i) => i !== item) : [...list, item];

/** One checkbox for each cookie that there is, or that is kept already. */
const CookieNames = ({
  onToggle,
  rule,
}: {
  onToggle: (name: string) => void;
  rule: Expression;
}) => {
  const [found, setFound] = useState<string[]>([]);
  const { expression, storeId } = rule;
  useEffect(
    () =>
      logFailure(
        findCookieNames(storeId, expression).then(setFound),
        'Could not read the cookies of an expression',
      ),
    [expression, storeId],
  );
  const kept = rule.cookieNames ?? [];
  const names = [...new Set([...kept, ...found])]
    .filter((name) => name !== MARKER_COOKIE)
    .sort((a, b) => a.localeCompare(b));
  return (
    <div style={{ maxHeight: '150px', overflow: 'auto' }}>
      {names.map((name) => (
        <div className="checkbox" key={name} style={{ marginLeft: '20px' }}>
          <Checkbox
            checked={kept.includes(name)}
            id={`${rule.id}-${name}`}
            onToggle={() => onToggle(name)}
            text={name}
          />
        </div>
      ))}
    </div>
  );
};

/** What an expression keeps. */
export const ExpressionOptions = ({ rule }: { rule: Expression }) => {
  const os = useAppState((state) => state.os);
  const send = useSend();
  const update = (changes: Partial<Expression>) =>
    send({ expression: { ...rule, ...changes }, type: 'updateExpression' });
  const cleaned = rule.cleanSiteData ?? [];
  const keepsAllCookies = rule.cleanAllCookies ?? true;
  const grey = rule.listType === 'GREY' ? 'Grey' : '';
  const hasSiteData =
    !isFirefoxAndroid(os) && !rule.expression.startsWith('file:');
  return (
    <div>
      {(hasSiteData ? SITE_DATA_TYPES : []).map((type) => (
        <div className="checkbox" key={type}>
          <Checkbox
            checked={!cleaned.includes(type)}
            id={`${rule.id}-clean${type}`}
            onToggle={() => update({ cleanSiteData: toggle(cleaned, type) })}
            text={t(`${KEEP_TEXTS[type]}${grey}Text`)}
          />
        </div>
      ))}
      <div className="checkbox">
        <Checkbox
          checked={keepsAllCookies}
          id={`${rule.id}-cleanAllCookies`}
          onToggle={() => update({ cleanAllCookies: !keepsAllCookies })}
          text={t(`keepAllCookies${grey}Text`)}
        />
      </div>
      {!keepsAllCookies && (
        <CookieNames
          onToggle={(name) =>
            update({ cookieNames: toggle(rule.cookieNames ?? [], name) })
          }
          rule={rule}
        />
      )}
    </div>
  );
};
