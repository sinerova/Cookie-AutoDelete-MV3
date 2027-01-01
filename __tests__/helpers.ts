import type { createBrowser } from './fakeBrowser';
import { createState } from '../src/state';
import { initStore, store } from '../src/store';
import type { Settings } from '../src/settings';
import type { Expression, ListType, State } from '../src/types';

/** The fake browser with its mocks. */
export const fake = () =>
  browser as unknown as ReturnType<typeof createBrowser>;

export const rule = (
  expression: string,
  listType: ListType = 'WHITE',
  more: Partial<Expression> = {},
): Expression => ({
  cleanSiteData: [],
  cookieNames: [],
  expression,
  id: expression,
  listType,
  storeId: 'default',
  ...more,
});

export const stateWith = (
  settings: Partial<Settings> = {},
  more: Partial<State> = {},
): State => {
  const state = createState('linux');
  return { ...state, ...more, settings: { ...state.settings, ...settings } };
};

/** Gives the background a store with these settings. */
export const startStore = (...args: Parameters<typeof stateWith>) =>
  initStore(stateWith(...args));
export const getState = () => store.getState();

export const cookie = (
  name: string,
  domain: string,
  more: Partial<browser.cookies.Cookie> = {},
) =>
  ({
    domain,
    name,
    path: '/',
    secure: true,
    storeId: world.isChrome ? '0' : 'firefox-default',
    value: 'secret',
    ...more,
  }) as browser.cookies.Cookie;

export const tab = (
  url: string,
  more: Partial<browser.tabs.Tab> = {},
): browser.tabs.Tab =>
  ({
    active: true,
    ...(!world.isChrome && { cookieStoreId: 'firefox-default' }),
    discarded: false,
    id: 7,
    incognito: false,
    index: 2,
    status: 'complete',
    url,
    ...more,
  }) as browser.tabs.Tab;

/** Lets everything that waits for a promise go on. */
export const settle = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};
