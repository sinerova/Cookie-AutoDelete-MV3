// SPDX-License-Identifier: MIT
import { t } from '../../i18n';
import { getSavedLists, isRecord, readExpression } from '../../savedState';
import type { ExpressionDraft } from '../../types';
import { parseExpressions } from '../expressionInput';
import { readJson } from '../files';

/** Reads an exported file. Returns what is valid in it, and what is wrong. */
export const importExpressions = async (
  file: File,
): Promise<{ errors: string[]; expressions: ExpressionDraft[] }> => {
  const json = await readJson(file);
  const errors: string[] = [];
  const expressions: ExpressionDraft[] = [];
  for (const [storeId, list] of getSavedLists(isRecord(json) ? json : {})) {
    if (!Array.isArray(list)) {
      errors.push(`- ${t('importListNotArray', storeId)}`);
      continue;
    }
    for (const saved of list) {
      const draft = readExpression(saved, storeId);
      if (!draft) {
        errors.push(`- ${JSON.stringify(saved)} (${storeId})`);
        continue;
      }
      const { invalid, valid } = parseExpressions(draft.expression);
      // An exported rule has an id, and says everything: the defaults are for new ones.
      const isExported = isRecord(saved) && typeof saved.id === 'string';
      const options = isExported
        ? { cleanAllCookies: true, cleanSiteData: [] }
        : {};
      expressions.push(
        ...valid.map((expression) => ({ ...options, ...draft, expression })),
      );
      errors.push(
        ...invalid.map((i) => `- ${i.text} (${storeId}) -> ${i.reason}`),
      );
    }
  }
  return { errors, expressions };
};
