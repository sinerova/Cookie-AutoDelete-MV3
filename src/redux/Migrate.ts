/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */
import { initialState } from './State';

/**
 * Settings that were removed. The first three only existed to carry the "clean
 * localStorage" option over from versions before 3.5.0. Browsers no longer have
 * plugins, so there is no plugin data to clean either.
 */
export const OBSOLETE_SETTINGS: readonly string[] = [
  'localstorageCleanup',
  'greyCleanLocalstorage',
  'whiteCleanLocalstorage',
  'pluginDataCleanup',
];

export const isObsoleteSetting = (name: string): boolean =>
  OBSOLETE_SETTINGS.includes(name);

/**
 * A stored or imported value, in the type of its setting. Old versions saved some
 * numbers as text. Undefined if it is no value for the setting: the text "false",
 * for example, would count as true.
 */
export const readSettingValue = (
  name: string,
  value: unknown,
): Setting['value'] | undefined => {
  const type = typeof initialState.settings[name]?.value;
  if (typeof value === type) return value as Setting['value'];
  if (type !== 'number' || typeof value !== 'string' || value.trim() === '')
    return undefined;
  return Number.isFinite(Number(value)) ? Number(value) : undefined;
};

/**
 * Drops the `cleanLocalStorage` flag and the plugin data type of older versions,
 * and the spaces around an expression, which they kept after an edit. An IP range
 * with a space before it matches nothing.
 */
export const sanitizeExpression = (stored: Expression): Expression => {
  const siteData: string[] | undefined = stored.cleanSiteData;
  const cleansPluginData = siteData?.includes('PluginData');
  // A damaged expression must not cost the rest of the state.
  const raw: unknown = stored.expression;
  const expression = typeof raw === 'string' ? raw.trim() : raw;
  if (
    !('cleanLocalStorage' in stored) &&
    !cleansPluginData &&
    expression === stored.expression
  )
    return stored;
  const copy: { [key: string]: unknown } = { ...stored, expression };
  delete copy.cleanLocalStorage;
  if (cleansPluginData)
    copy.cleanSiteData = siteData?.filter((sd) => sd !== 'PluginData');
  return copy as unknown as Expression;
};

/**
 * Cleans up stored state from older versions so the rest of the code can
 * ignore it: the obsolete settings and what sanitizeExpression() removes are
 * dropped. Everything else is kept exactly as stored.
 */
export const sanitizeState = (raw: Partial<State>): Partial<State> => {
  const state = { ...raw };
  if (state.settings) {
    state.settings = Object.fromEntries(
      Object.entries(state.settings).filter(
        ([name]) => !isObsoleteSetting(name),
      ),
    ) as State['settings'];
  }
  if (state.lists) {
    state.lists = Object.fromEntries(
      Object.entries(state.lists).map(([storeId, expressions]) => [
        storeId,
        expressions.map(sanitizeExpression),
      ]),
    );
  }
  return state;
};
