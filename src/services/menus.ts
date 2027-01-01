// SPDX-License-Identifier: MIT
import { t } from '../i18n';
import { store } from '../store';
import type { ListType } from '../types';
import { getTabStoreId } from './cookies';
import { getHostname, localFileToRegex } from './domains';
import { getListId } from './lists';
import { logError } from './log';
import { cleanSiteOfTab, MANUAL_CLEANUPS } from './manualCleanup';
import { notify } from './notifications';
import { cleanUp } from './scheduler';
import { siteDataText } from './siteData';

type Click = browser.contextMenus.OnClickData;
type Tab = browser.tabs.Tab;
type Properties = browser.menus._CreateCreateProperties;

interface MenuItem extends Properties {
  /** Menus outlive a suspended background, so every item needs an id. */
  id: string;
  onClick?: (click: Click, tab: Tab) => Promise<void> | void;
}

const PARENT_CLEAN = 'cad-parent-clean';
const PARENT_EXPRESSION = 'cad-parent-expression';

const addExpression = (
  input: string,
  listType: ListType,
  cookieStoreId: string,
): void => {
  const state = store.getState();
  if (input === '' || input === '*.') {
    notify(state, t('addNewExpressionNotificationFailed'));
    return;
  }
  const expression = localFileToRegex(input);
  const storeId = getListId(state, cookieStoreId);
  const name = state.containerNames[storeId];
  const list = name === undefined ? storeId : `${storeId} (${name})`;
  const text = t('addNewExpressionNotification', expression, listType, list);
  notify(state, `${text}\n${t('addNewExpressionNotificationIgnore')}`);
  store.dispatch({
    expressions: [{ expression, listType, storeId }],
    type: 'addExpressions',
  });
};

const getCleanItems = (): MenuItem[] => [
  { id: PARENT_CLEAN, title: t('contextMenusParentClean') },
  {
    id: 'cad-clean',
    onClick: () => cleanUp({ greyCleanup: false, ignoreOpenTabs: false }),
    parentId: PARENT_CLEAN,
    title: t('cleanText'),
  },
  {
    id: 'cad-clean-open',
    onClick: () => cleanUp({ greyCleanup: false, ignoreOpenTabs: true }),
    parentId: PARENT_CLEAN,
    title: t('cleanIgnoringOpenTabsText'),
  },
  { id: 'cad-separator-clean', parentId: PARENT_CLEAN, type: 'separator' },
  {
    enabled: false,
    id: 'cad-clean-warning',
    parentId: PARENT_CLEAN,
    title: t('cleanupActionsBypass'),
  },
  ...MANUAL_CLEANUPS.map((what) => ({
    id: `cad-clean-sitedata-${what}`,
    onClick: async (_click: Click, tab: Tab) => {
      const state = store.getState();
      if (getHostname(tab.url) !== '') {
        await cleanSiteOfTab(state, what, tab);
        return;
      }
      const names = { All: 'siteDataText', Cookies: 'cookiesText' } as const;
      const name =
        what === 'All' || what === 'Cookies'
          ? t(names[what])
          : siteDataText(what);
      const page = [tab.title, tab.url].join('\n\n');
      notify(state, `${t('manualCleanError', name)}\n\n${page}`);
    },
    parentId: PARENT_CLEAN,
    title: t(`manualCleanSiteData${what}`),
  })),
];

const SOURCES = [
  { context: 'link', key: 'link', name: 'Link' },
  { context: 'page', key: 'page', name: 'Page' },
  { context: 'selection', key: 'select', name: 'Text' },
] as const;
const SCOPES = [
  { key: 'domain', name: 'Domain', prefix: '' },
  { key: 'subs', name: 'Subdomain', prefix: '*.' },
] as const;
const LISTS = [
  { key: 'grey', listType: 'GREY', title: 'toGreyListText' },
  { key: 'white', listType: 'WHITE', title: 'toWhiteListText' },
] as const;

type Source = (typeof SOURCES)[number]['key'];

/** The sites to add for a click. A selection may hold several. */
const getClickedSites = (source: Source, click: Click): string[] => {
  if (source === 'select')
    return (click.selectionText ?? '')
      .split(',')
      .map((text) => encodeURI(text.trim()));
  return [getHostname(source === 'link' ? click.linkUrl : click.pageUrl)];
};

/** Adds the domain, or its subdomains, of a link, the page or a selection to a list. */
const getExpressionItems = (): MenuItem[] => [
  {
    contexts: SOURCES.map(({ context }) => context),
    id: PARENT_EXPRESSION,
    title: t('contextMenusParentExpression'),
  },
  ...SOURCES.flatMap((source) =>
    SCOPES.flatMap((scope): MenuItem[] => {
      const parentId = `cad-parent-${source.key}-${scope.key}`;
      const args = source.key === 'select' ? ['%s'] : [];
      return [
        {
          contexts: [source.context],
          id: parentId,
          parentId: PARENT_EXPRESSION,
          title: t(`contextMenusSelected${scope.name}${source.name}`, ...args),
        },
        ...LISTS.map(({ key, listType, title }) => ({
          contexts: [source.context],
          id: `cad-${source.key}-add-${key}-${scope.key}`,
          onClick: (click: Click, tab: Tab) => {
            for (const site of getClickedSites(source.key, click))
              addExpression(
                `${scope.prefix}${site}`,
                listType,
                getTabStoreId(tab),
              );
          },
          parentId,
          title: t(title),
        })),
      ];
    }),
  ),
];

const getMenuItems = (): MenuItem[] => [
  ...getCleanItems(),
  { id: 'cad-separator-expression', type: 'separator' },
  ...getExpressionItems(),
  { id: 'cad-separator-active-mode', type: 'separator' },
  {
    checked: store.getState().settings.activeMode,
    id: 'cad-active-mode',
    onClick: ({ checked }) =>
      store.dispatch({
        settings: { activeMode: checked === true },
        type: 'updateSettings',
      }),
    title: t('activeModeText'),
    type: 'checkbox',
  },
  {
    id: 'cad-settings',
    onClick: async (_click, { index }) => {
      const url = '/settings/settings.html#tabSettings';
      await browser.tabs.create({ index: index + 1, url });
    },
    title: t('settingsText'),
  },
];

const logLastError = (): void => {
  const { lastError } = browser.runtime;
  if (lastError) logError('Could not change a menu', lastError.message);
};

/**
 * Creates the menus, or removes them when they are switched off. They outlive a
 * suspended background, so this is not for every wake-up. Firefox for Android has none.
 */
export const updateMenus = async (): Promise<void> => {
  const { os, settings } = store.getState();
  if (os === 'android') return;
  await browser.contextMenus.removeAll();
  if (!settings.contextMenus) return;
  for (const { onClick, ...item } of getMenuItems()) {
    browser.contextMenus.create(
      { contexts: ['action', 'page'], ...item },
      logLastError,
    );
  }
};

export const onMenuClicked = async (click: Click, tab?: Tab): Promise<void> => {
  const active = { active: true, currentWindow: true };
  const clickedTab = tab ?? (await browser.tabs.query(active))[0];
  const item = getMenuItems().find(({ id }) => id === click.menuItemId);
  if (clickedTab) await item?.onClick?.(click, clickedTab);
};
