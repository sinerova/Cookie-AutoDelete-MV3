// SPDX-License-Identifier: MIT
import type { Expression, State } from '../types';
import { isChrome } from './browser';
import { firstMatch } from './matcher';

/**
 * The id of the expression list for a cookie store. Private windows have a list of
 * their own. Containers share the default list unless support for them is on.
 */
export const getListId = (
  { settings }: Pick<State, 'settings'>,
  storeId: string,
): string => {
  if (storeId === '1') return 'private';
  if (storeId === 'firefox-private') return storeId;
  const isShared = !isChrome() && !settings.contextualIdentities;
  return isShared || ['', '0', 'firefox-default'].includes(storeId)
    ? 'default'
    : storeId;
};

/** The expression that decides about a site in a cookie store. */
export const matchExpression = (
  state: Pick<State, 'lists' | 'settings'>,
  storeId: string,
  hostname: string,
): Expression | undefined =>
  firstMatch(state.lists[getListId(state, storeId)] ?? [], hostname);

/** The cookie store that an expression list is for. */
export const getStoreIdOfList = (listId: string): string => {
  if (isChrome()) return listId === 'private' ? '1' : '0';
  return listId === 'default' ? 'firefox-default' : listId;
};
