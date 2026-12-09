/**
 * Copyright (c) 2017-2022 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import { addExpression, cookieCleanup, updateSetting } from '../redux/Actions';
import {
  clearCookiesForThisDomain,
  clearLocalStorageForThisDomain,
  clearSiteDataForThisDomain,
} from './CleanupService';
import {
  cadLog,
  getHostname,
  getSetting,
  getSupportedSiteDataTypes,
  localFileToRegex,
  parseCookieStoreId,
  showNotification,
  siteDataToBrowser,
} from './Libs';
import StoreUser from './StoreUser';
import { ListType, SettingID, SiteDataType } from '../typings/Enums';

const EXPRESSION_SOURCES = [
  { context: 'link', key: 'LINK', title: 'Link' },
  { context: 'page', key: 'PAGE', title: 'Page' },
  { context: 'selection', key: 'SELECT', title: 'Text' },
] as const;
const EXPRESSION_SCOPES = [
  { key: 'DOMAIN', subs: false, title: 'Domain' },
  { key: 'SUBS', subs: true, title: 'Subdomain' },
] as const;
const EXPRESSION_LISTS = [
  { key: 'GREY', listType: ListType.GREY, title: 'toGreyListText' },
  { key: 'WHITE', listType: ListType.WHITE, title: 'toWhiteListText' },
] as const;

export default class ContextMenuEvents extends StoreUser {
  public static MenuID = {
    ACTIVE_MODE: 'cad-active-mode',
    CLEAN: 'cad-clean',
    CLEAN_OPEN: 'cad-clean-open',
    CLEAN_WARNING: 'cad-clean-warning',
    LINK_ADD_GREY_DOMAIN: 'cad-link-add-grey-domain',
    LINK_ADD_GREY_SUBS: 'cad-link-add-grey-subs',
    LINK_ADD_WHITE_DOMAIN: 'cad-link-add-white-domain',
    LINK_ADD_WHITE_SUBS: 'cad-link-add-white-subs',
    PAGE_ADD_GREY_DOMAIN: 'cad-page-add-grey-domain',
    PAGE_ADD_GREY_SUBS: 'cad-page-add-grey-subs',
    PAGE_ADD_WHITE_DOMAIN: 'cad-page-add-white-domain',
    PAGE_ADD_WHITE_SUBS: 'cad-page-add-white-subs',
    PARENT_CLEAN: 'cad-parent-clean',
    PARENT_EXPRESSION: 'cad-parent-expression',
    PARENT_LINK_DOMAIN: 'cad-parent-link-domain',
    PARENT_LINK_SUBS: 'cad-parent-link-subs',
    PARENT_PAGE_DOMAIN: 'cad-parent-page-domain',
    PARENT_PAGE_SUBS: 'cad-parent-page-subs',
    PARENT_SELECT_DOMAIN: 'cad-parent-select-domain',
    PARENT_SELECT_SUBS: 'cad-parent-select-subs',
    MANUAL_CLEAN_SITEDATA: 'cad-clean-sitedata-',
    SELECT_ADD_GREY_DOMAIN: 'cad-select-add-grey-domain',
    SELECT_ADD_GREY_SUBS: 'cad-select-add-grey-subs',
    SELECT_ADD_WHITE_DOMAIN: 'cad-select-add-white-domain',
    SELECT_ADD_WHITE_SUBS: 'cad-select-add-white-subs',
    SEPARATOR_ACTIVE_MODE: 'cad-separator-active-mode',
    SEPARATOR_CLEAN: 'cad-separator-clean',
    SEPARATOR_EXPRESSION: 'cad-separator-expression',
    SETTINGS: 'cad-settings',
  };

  /** The id of a menu item, by its MenuID key. */
  protected static menuId(key: string): string {
    return ContextMenuEvents.MenuID[
      key as keyof typeof ContextMenuEvents.MenuID
    ];
  }

  /** The "add expression" menu item with this id, if it is one. */
  protected static expressionRule(menuItemId: string | number) {
    return ContextMenuEvents.expressionRuleMap.get(String(menuItemId));
  }

  private static readonly expressionRuleMap = (() => {
    const map = new Map<
      string,
      {
        list: (typeof EXPRESSION_LISTS)[number];
        name: string;
        scope: (typeof EXPRESSION_SCOPES)[number];
        source: (typeof EXPRESSION_SOURCES)[number];
      }
    >();
    for (const source of EXPRESSION_SOURCES) {
      for (const scope of EXPRESSION_SCOPES) {
        for (const list of EXPRESSION_LISTS) {
          const name = `${source.key}_ADD_${list.key}_${scope.key}`;
          map.set(ContextMenuEvents.menuId(name), {
            list,
            name,
            scope,
            source,
          });
        }
      }
    }
    return map;
  })();

  public static menuInit(): void {
    if (!browser.contextMenus) return;
    if (
      !getSetting(
        StoreUser.store.getState(),
        SettingID.CONTEXT_MENUS,
      ) as boolean
    )
      return;
    // Clean Option Group
    ContextMenuEvents.menuCreate({
      id: ContextMenuEvents.MenuID.PARENT_CLEAN,
      title: browser.i18n.getMessage('contextMenusParentClean'),
    });
    // Regular Clean (exclude open tabs)
    ContextMenuEvents.menuCreate({
      id: ContextMenuEvents.MenuID.CLEAN,
      parentId: ContextMenuEvents.MenuID.PARENT_CLEAN,
      title: browser.i18n.getMessage('cleanText'),
    });
    // Clean (include open tabs)
    ContextMenuEvents.menuCreate({
      id: ContextMenuEvents.MenuID.CLEAN_OPEN,
      parentId: ContextMenuEvents.MenuID.PARENT_CLEAN,
      title: browser.i18n.getMessage('cleanIgnoringOpenTabsText'),
    });
    // Separator
    ContextMenuEvents.menuCreate({
      id: ContextMenuEvents.MenuID.SEPARATOR_CLEAN,
      parentId: ContextMenuEvents.MenuID.PARENT_CLEAN,
      type: 'separator',
    });
    // Cleanup Warning
    ContextMenuEvents.menuCreate({
      enabled: false,
      id: ContextMenuEvents.MenuID.CLEAN_WARNING,
      parentId: ContextMenuEvents.MenuID.PARENT_CLEAN,
      title: browser.i18n.getMessage('cleanupActionsBypass'),
    });
    // Clean all available site data for domain.
    // SiteDataType (declare enum via Global.d.ts) somehow doesn't exist through the browser...
    [
      ...getSupportedSiteDataTypes(StoreUser.store.getState().cache),
      'All',
      'Cookies',
    ]
      .sort()
      .forEach((sd) => {
        ContextMenuEvents.menuCreate({
          id: `${ContextMenuEvents.MenuID.MANUAL_CLEAN_SITEDATA}${sd}`,
          parentId: ContextMenuEvents.MenuID.PARENT_CLEAN,
          title: browser.i18n.getMessage(`manualCleanSiteData${sd}`),
        });
      });
    // Separator
    ContextMenuEvents.menuCreate({
      id: ContextMenuEvents.MenuID.SEPARATOR_EXPRESSION,
      type: 'separator',
    });
    // Add Expression Option Group: link / page / selection, each for the domain and its subdomains.
    ContextMenuEvents.menuCreate({
      contexts: ['link', 'page', 'selection'],
      id: ContextMenuEvents.MenuID.PARENT_EXPRESSION,
      title: browser.i18n.getMessage('contextMenusParentExpression'),
    });
    for (const source of EXPRESSION_SOURCES) {
      for (const scope of EXPRESSION_SCOPES) {
        const parentId = ContextMenuEvents.menuId(
          `PARENT_${source.key}_${scope.key}`,
        );
        ContextMenuEvents.menuCreate({
          contexts: [source.context],
          id: parentId,
          parentId: ContextMenuEvents.MenuID.PARENT_EXPRESSION,
          title: browser.i18n.getMessage(
            `contextMenusSelected${scope.title}${source.title}`,
            source.key === 'SELECT' ? ['%s'] : undefined,
          ),
        });
        for (const list of EXPRESSION_LISTS) {
          ContextMenuEvents.menuCreate({
            contexts: [source.context],
            id: ContextMenuEvents.menuId(
              `${source.key}_ADD_${list.key}_${scope.key}`,
            ),
            parentId,
            title: browser.i18n.getMessage(list.title),
          });
        }
      }
    }
    // Separator
    ContextMenuEvents.menuCreate({
      id: ContextMenuEvents.MenuID.SEPARATOR_ACTIVE_MODE,
      type: 'separator',
    });
    // Active Mode
    ContextMenuEvents.menuCreate({
      checked: getSetting(
        StoreUser.store.getState(),
        SettingID.ACTIVE_MODE,
      ) as boolean,
      id: ContextMenuEvents.MenuID.ACTIVE_MODE,
      title: browser.i18n.getMessage('activeModeText'),
      type: 'checkbox',
    });
    // CAD Settings Page.  Opens in a new tab next to the current one.
    ContextMenuEvents.menuCreate({
      id: ContextMenuEvents.MenuID.SETTINGS,
      title: browser.i18n.getMessage('settingsText'),
    });
  }

  /**
   * Recreates all menus. Menus survive background suspension, so this runs once
   * per browser session and when the setting is turned on - never per wake-up.
   */
  public static async menuRebuild(): Promise<void> {
    if (!browser.contextMenus) return;
    await browser.contextMenus.removeAll();
    ContextMenuEvents.menuInit();
  }

  public static async menuClear(): Promise<void> {
    await browser.contextMenus.removeAll();
    cadLog(
      {
        msg: `ContextMenuEvents.menuClear:  Context Menu has been removed.`,
      },
      getSetting(StoreUser.store.getState(), SettingID.DEBUG_MODE) as boolean,
    );
  }

  protected static menuCreate(
    // Every item, separators included, needs an id: menus outlive a suspended background.
    createProperties: Parameters<typeof browser.contextMenus.create>[0] & {
      id: string;
    },
  ): number | string {
    return browser.contextMenus.create(
      {
        ...createProperties,
        contexts: createProperties.contexts
          ? createProperties.contexts
          : ['action', 'page'],
      },
      ContextMenuEvents.onCreatedOrUpdated,
    );
  }

  public static updateMenuItemCheckbox(id: string, checked: boolean): void {
    browser.contextMenus
      .update(id, {
        checked,
      })
      .then(ContextMenuEvents.onCreatedOrUpdated)
      .catch((e) => {
        // e.g. the menu does not exist because context menus are disabled.
        cadLog(
          {
            msg: `ContextMenuEvents.updateMenuItemCheckbox: could not update "${id}": ${e}`,
            type: 'warn',
          },
          getSetting(
            StoreUser.store.getState(),
            SettingID.DEBUG_MODE,
          ) as boolean,
        );
      });
    cadLog(
      {
        msg: `ContextMenuEvents.updateMenuItemCheckbox: Updated Menu Item.`,
        x: { id, checked },
      },
      getSetting(StoreUser.store.getState(), SettingID.DEBUG_MODE) as boolean,
    );
  }

  public static onCreatedOrUpdated(): void {
    const debug = getSetting(
      StoreUser.store.getState(),
      SettingID.DEBUG_MODE,
    ) as boolean;
    if (browser.runtime.lastError) {
      cadLog(
        {
          msg: `ContextMenuEvents.onCreatedOrUpdated received an error: ${browser.runtime.lastError}`,
          type: 'error',
        },
        true,
      );
    } else {
      cadLog(
        {
          msg: `ContextMenuEvents.onCreatedOrUpdated:  Create/Update contextMenuItem was successful.`,
        },
        debug,
      );
    }
  }

  public static async onContextMenuClicked(
    info: browser.contextMenus.OnClickData,
    tab: browser.tabs.Tab,
  ): Promise<void> {
    const debug = getSetting(
      StoreUser.store.getState(),
      SettingID.DEBUG_MODE,
    ) as boolean;
    const contextualIdentities = getSetting(
      StoreUser.store.getState(),
      SettingID.CONTEXTUAL_IDENTITIES,
    ) as boolean;
    cadLog(
      {
        msg: `ContextMenuEvents.onContextMenuClicked:  Data received`,
        x: { info, tab },
      },
      debug,
    );
    const cookieStoreId = (tab && tab.cookieStoreId) || '';
    const selectionText = (info && info.selectionText) || '';
    if (
      info.menuItemId
        .toString()
        .startsWith(ContextMenuEvents.MenuID.MANUAL_CLEAN_SITEDATA)
    ) {
      const siteData = info.menuItemId
        .toString()
        .slice(ContextMenuEvents.MenuID.MANUAL_CLEAN_SITEDATA.length);
      const hostname = getHostname(tab.url);
      if (!hostname) {
        cadLog(
          {
            msg: `ContextMenuEvents.onContextMenuClicked cannot clean ${siteData} from tab:`,
            type: 'warn',
            x: { tab },
          },
          debug,
        );
        const siteDataLabelKey =
          siteData === 'All'
            ? 'siteDataText'
            : siteData === 'Cookies'
              ? 'cookiesText'
              : `${siteDataToBrowser(siteData as SiteDataType)}Text`;
        showNotification({
          duration: getSetting(
            StoreUser.store.getState(),
            SettingID.NOTIFY_DURATION,
          ) as number,
          msg: `${browser.i18n.getMessage('manualCleanError', [
            browser.i18n.getMessage(siteDataLabelKey),
          ])}\n
              ${tab.title}\n\n
              ${tab.url}
              `,
        });
        return;
      }
      cadLog(
        {
          msg: `ContextMenuEvents.onContextMenuClicked triggered Clean Site Data (${siteData}) For This Domain.`,
        },
        debug,
      );
      if (siteData === 'Cookies') {
        await clearCookiesForThisDomain(StoreUser.store.getState(), tab);
        return;
      }
      switch (siteData) {
        case 'All': {
          const state = StoreUser.store.getState();
          await clearSiteDataForThisDomain(state, 'All', hostname);
          await clearCookiesForThisDomain(state, tab);
          await clearLocalStorageForThisDomain(state, tab);
          break;
        }
        case SiteDataType.CACHE:
        case SiteDataType.INDEXEDDB:
        case SiteDataType.PLUGINDATA:
        case SiteDataType.SERVICEWORKERS:
          await clearSiteDataForThisDomain(
            StoreUser.store.getState(),
            siteData,
            hostname,
          );
          break;
        case SiteDataType.LOCALSTORAGE:
          await clearLocalStorageForThisDomain(StoreUser.store.getState(), tab);
          break;
        default:
          cadLog(
            {
              msg: `ContextMenuEvents.onContextMenuClicked received unknown manual clean site data type: ${info.menuItemId}`,
              type: 'warn',
              x: { info, tab },
            },
            debug,
          );
          break;
      }
      return;
    }

    const rule = ContextMenuEvents.expressionRule(info.menuItemId);
    if (rule) {
      const url = rule.source.key === 'LINK' ? info.linkUrl : info.pageUrl;
      cadLog(
        {
          msg: `ContextMenuEvents.onContextMenuClicked:  menuItemId was ${rule.name}.`,
          x: {
            selectionText: info.selectionText,
            url,
            hostname:
              rule.source.key === 'SELECT' ? undefined : getHostname(url),
            cookieStoreId,
            parsedCookieStoreId: parseCookieStoreId(
              contextualIdentities,
              cookieStoreId,
            ),
          },
        },
        debug,
      );
      const prefix = rule.scope.subs ? '*.' : '';
      if (rule.source.key === 'SELECT') {
        // A selection may hold several comma separated domains.
        selectionText
          .trim()
          .split(',')
          .forEach((text) => {
            ContextMenuEvents.addNewExpression(
              `${prefix}${encodeURI(text.trim())}`,
              rule.list.listType,
              cookieStoreId,
            );
          });
      } else {
        ContextMenuEvents.addNewExpression(
          `${prefix}${getHostname(url)}`,
          rule.list.listType,
          cookieStoreId,
        );
      }
      return;
    }

    switch (info.menuItemId) {
      case ContextMenuEvents.MenuID.CLEAN:
        cadLog(
          {
            msg: `ContextMenuEvents.onContextMenuClicked triggered Normal Clean.`,
          },
          debug,
        );
        StoreUser.store.dispatch(
          cookieCleanup({
            greyCleanup: false,
            ignoreOpenTabs: false,
          }),
        );
        break;
      case ContextMenuEvents.MenuID.CLEAN_OPEN:
        cadLog(
          {
            msg: `ContextMenuEvents.onContextMenuClicked triggered Clean, include open tabs.`,
          },
          debug,
        );
        StoreUser.store.dispatch(
          cookieCleanup({
            greyCleanup: false,
            ignoreOpenTabs: true,
          }),
        );
        break;
      case ContextMenuEvents.MenuID.ACTIVE_MODE:
        if (
          Object.prototype.hasOwnProperty.call(info, 'checked') &&
          Object.prototype.hasOwnProperty.call(info, 'wasChecked') &&
          info.checked !== info.wasChecked
        ) {
          cadLog(
            {
              msg: `ContextMenuEvents.onContextMenuClicked changed Automatic Cleaning value to:  ${info.checked}.`,
            },
            debug,
          );
          // Setting Updated.
          StoreUser.store.dispatch(
            updateSetting({
              name: SettingID.ACTIVE_MODE,
              value: Boolean(info.checked),
            }),
          );
        }
        break;
      case ContextMenuEvents.MenuID.SETTINGS:
        cadLog(
          {
            msg: `ContextMenuEvents.onContextMenuClicked triggered Open Settings.`,
          },
          debug,
        );
        await browser.tabs.create({
          index: tab.index + 1,
          url: '/settings/settings.html#tabSettings',
        });
        break;
      default:
        cadLog(
          {
            msg: `ContextMenuEvents.onContextMenuClicked received unknown menu id: ${info.menuItemId}`,
            type: 'warn',
            x: { info, tab },
          },
          debug,
        );
        break;
    }
  }

  protected static addNewExpression(
    input: string,
    listType: ListType,
    cookieStoreId: string | undefined,
  ): void {
    if (input.trim() === '' || input === '*.') {
      showNotification({
        duration: getSetting(
          StoreUser.store.getState(),
          SettingID.NOTIFY_DURATION,
        ) as number,
        msg: `${browser.i18n.getMessage('addNewExpressionNotificationFailed')}`,
      });
      return;
    }
    const payload = {
      expression: localFileToRegex(input.trim()),
      listType,
      storeId: parseCookieStoreId(
        getSetting(
          StoreUser.store.getState(),
          SettingID.CONTEXTUAL_IDENTITIES,
        ) as boolean,
        cookieStoreId,
      ),
    };
    cadLog(
      {
        msg: `background.addNewExpression - Parsed from Right-Click:`,
        x: payload,
      },
      getSetting(StoreUser.store.getState(), SettingID.DEBUG_MODE) as boolean,
    );
    const cache = StoreUser.store.getState().cache;
    showNotification({
      duration: getSetting(
        StoreUser.store.getState(),
        SettingID.NOTIFY_DURATION,
      ) as number,
      msg: `${browser.i18n.getMessage('addNewExpressionNotification', [
        payload.expression,
        payload.listType,
        `${payload.storeId}${
          (getSetting(
            StoreUser.store.getState(),
            SettingID.CONTEXTUAL_IDENTITIES,
          ) as boolean)
            ? cache[payload.storeId] !== undefined
              ? ` (${cache[payload.storeId]})`
              : ''
            : ''
        }`,
      ])}\n${browser.i18n.getMessage('addNewExpressionNotificationIgnore')}`,
    });
    StoreUser.store.dispatch(addExpression(payload));
  }
}
