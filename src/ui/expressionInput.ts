// SPDX-License-Identifier: MIT
import { t } from '../i18n';

const getRegExpError = (pattern: string): string => {
  try {
    new RegExp(pattern);
    return '';
  } catch (e) {
    return t('inputErrorRegExp', String(e));
  }
};

/** Why a text is not a valid expression, or "". */
export const validateExpression = (text: string): string => {
  // An empty regular expression would match, and so keep, every site.
  if (text === '' || text === '//') return t('inputErrorEmpty');
  const space = text.includes(' ') ? t('inputErrorSpace') : '';
  if (/^\/.+\/$/.test(text)) return getRegExpError(text.slice(1, -1)) || space;
  if (text.startsWith('/')) return t('inputErrorSlashStartMissingEnd');
  if (text.endsWith('/')) return t('inputErrorSlashEndMissingStart');
  return text.includes(',') ? t('inputErrorComma') : space;
};

/**
 * Splits a text at its commas, except those inside a /regular expression/. Nothing
 * after the start of an unfinished one is taken for another expression.
 */
const splitExpressions = (text: string): string[] =>
  (text.match(/\s*\/.*?(?:\/\s*(?=,|$)|$)|[^,]+/g) ?? [])
    .map((part) => part.trim().replaceAll(/\s*,\s*/g, ','))
    .filter((part) => part !== '');

/** Sorts the expressions in a text into valid ones, and others with the reason. */
export const parseExpressions = (
  text: string,
): { invalid: { reason: string; text: string }[]; valid: string[] } => {
  const parts = splitExpressions(text).map((part) => ({
    reason: validateExpression(part),
    text: part,
  }));
  return {
    invalid: parts.filter(({ reason }) => reason !== ''),
    valid: parts.filter(({ reason }) => reason === '').map((p) => p.text),
  };
};
