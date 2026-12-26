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
  clearAllForThisDomain,
  clearCookiesForThisDomain,
  clearLocalStorageForThisDomain,
  clearSiteDataForThisDomain,
} from './CleanupService';
import {
  cadLog,
  getHostname,
  getSetting,
  getTabCookieStoreId,
  localFileToRegex,
  parseCookieStoreId,
  showNotification,
  SITEDATATYPES,
  siteDataToBrowser,
} from './Libs';
import StoreUser from './StoreUser';
import { ListType, SettingID, SiteDataType } from '../typings/Enums';

const EXPRESSION_SOURCES = [
  { context: 'link', key: 'link', title: 'Link' },
  { context: 'page', key: 'page', title: 'Page' },
  { context: 'selection', key: 'select', title: 'Text' },
] as const;
const EXPRESSION_SCOPES = [
  { key: 'domain', subs: false, title: 'Domain' },
  { key: 'subs', subs: true, title: 'Subdomain' },
] as const;
const EXPRESSION_LISTS = [
  { key: 'grey', listType: ListType.GREY, title: 'toGreyListText' },
  { key: 'white', listType: ListType.WHITE, title: 'toWhiteListText' },
] as const;
/** The submenus with "add expression" items, e.g. for the domain of a link. */
const EXPRESSION_MENUS = EXPRESSION_SOURCES.flatMap((source) =>
  EXPRESSION_SCOPES.map((scope) => ({
    id: `cad-parent-${source.key}-${scope.key}`,
    items: EXPRESSION_LISTS.map((list) => ({
      id: `cad-${source.key}-add-${list.key}-${scope.key}`,
      list,
      scope,
      source,
    })),
    scope,
    source,
  })),
);

export default class ContextMenuEvents extends StoreUser {
  public static MenuID = {
    ACTIVE_MODE: 'cad-active-mode',
    CLEAN: 'cad-clean',
    CLEAN_OPEN: 'cad-clean-open',
    CLEAN_WARNING: 'cad-clean-warning',
    PARENT_CLEAN: 'cad-parent-clean',
    PARENT_EXPRESSION: 'cad-parent-expression',
    MANUAL_CLEAN_SITEDATA: 'cad-clean-sitedata-',
    SEPARATOR_ACTIVE_MODE: 'cad-separator-active-mode',
    SEPARATOR_CLEAN: 'cad-separator-clean',
    SEPARATOR_EXPRESSION: 'cad-separator-expression',
    SETTINGS: 'cad-settings',
  };

  public static menuInit(): void {
    if (!browser.contextMenus) return;
    if (
      !getSetting(
        StoreUser.store.getState(),
        SettingID.CONTEXT_MENUS,
      ) as boolean
    )
      return;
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
    ContextMenuEvents.menuCreate({
      id: ContextMenuEvents.MenuID.SEPARATOR_CLEAN,
      parentId: ContextMenuEvents.MenuID.PARENT_CLEAN,
      type: 'separator',
    });
    ContextMenuEvents.menuCreate({
      enabled: false,
      id: ContextMenuEvents.MenuID.CLEAN_WARNING,
      parentId: ContextMenuEvents.MenuID.PARENT_CLEAN,
      title: browser.i18n.getMessage('cleanupActionsBypass'),
    });
    // Clean all available site data for domain.
    [...SITEDATATYPES, 'All', 'Cookies'].sort().forEach((sd) => {
      ContextMenuEvents.menuCreate({
        id: `${ContextMenuEvents.MenuID.MANUAL_CLEAN_SITEDATA}${sd}`,
        parentId: ContextMenuEvents.MenuID.PARENT_CLEAN,
        title: browser.i18n.getMessage(`manualCleanSiteData${sd}`),
      });
    });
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
    for (const { id: parentId, items, scope, source } of EXPRESSION_MENUS) {
      ContextMenuEvents.menuCreate({
        contexts: [source.context],
        id: parentId,
        parentId: ContextMenuEvents.MenuID.PARENT_EXPRESSION,
        title: browser.i18n.getMessage(
          `contextMenusSelected${scope.title}${source.title}`,
          source.key === 'select' ? ['%s'] : undefined,
        ),
      });
      for (const { id, list } of items) {
        ContextMenuEvents.menuCreate({
          contexts: [source.context],
          id,
          parentId,
          title: browser.i18n.getMessage(list.title),
        });
      }
    }
    ContextMenuEvents.menuCreate({
      id: ContextMenuEvents.MenuID.SEPARATOR_ACTIVE_MODE,
      type: 'separator',
    });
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
    if (!browser.contextMenus) return;
    await browser.contextMenus.removeAll();
    ContextMenuEvents.debugLog(
      `ContextMenuEvents.menuClear:  Context Menu has been removed.`,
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
    if (!browser.contextMenus) return;
    browser.contextMenus
      .update(id, {
        checked,
      })
      .then(ContextMenuEvents.onCreatedOrUpdated)
      .catch((e) => {
        // e.g. the menu does not exist because context menus are disabled.
        ContextMenuEvents.debugLog(
          `ContextMenuEvents.updateMenuItemCheckbox: could not update "${id}": ${e}`,
          undefined,
          'warn',
        );
      });
    ContextMenuEvents.debugLog(
      `ContextMenuEvents.updateMenuItemCheckbox: Updated Menu Item.`,
      () => ({ id, checked }),
    );
  }

  public static onCreatedOrUpdated(): void {
    if (browser.runtime.lastError) {
      cadLog(
        {
          msg: `ContextMenuEvents.onCreatedOrUpdated received an error: ${browser.runtime.lastError.message}`,
          type: 'error',
        },
        true,
      );
    } else {
      ContextMenuEvents.debugLog(
        `ContextMenuEvents.onCreatedOrUpdated:  Create/Update contextMenuItem was successful.`,
      );
    }
  }

  public static async onContextMenuClicked(
    info: browser.contextMenus.OnClickData,
    tab: browser.tabs.Tab,
  ): Promise<void> {
    const contextualIdentities = getSetting(
      StoreUser.store.getState(),
      SettingID.CONTEXTUAL_IDENTITIES,
    ) as boolean;
    ContextMenuEvents.debugLog(
      `ContextMenuEvents.onContextMenuClicked:  Data received`,
      () => ({ info, tab }),
    );
    const cookieStoreId = getTabCookieStoreId(tab);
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
        ContextMenuEvents.debugLog(
          `ContextMenuEvents.onContextMenuClicked cannot clean ${siteData} from tab:`,
          () => ({ tab }),
          'warn',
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
      ContextMenuEvents.debugLog(
        `ContextMenuEvents.onContextMenuClicked triggered Clean Site Data (${siteData}) For This Domain.`,
      );
      switch (siteData) {
        case 'All':
          await clearAllForThisDomain(
            StoreUser.store.getState(),
            hostname,
            tab,
          );
          break;
        case 'Cookies':
          await clearCookiesForThisDomain(StoreUser.store.getState(), tab);
          break;
        case SiteDataType.CACHE:
        case SiteDataType.INDEXEDDB:
        case SiteDataType.SERVICEWORKERS:
          await clearSiteDataForThisDomain(
            StoreUser.store.getState(),
            siteData,
            hostname,
            tab,
          );
          break;
        case SiteDataType.LOCALSTORAGE:
          await clearLocalStorageForThisDomain(StoreUser.store.getState(), tab);
          break;
        default:
          ContextMenuEvents.debugLog(
            `ContextMenuEvents.onContextMenuClicked received unknown manual clean site data type: ${info.menuItemId}`,
            () => ({ info, tab }),
            'warn',
          );
          break;
      }
      return;
    }

    const rule = EXPRESSION_MENUS.flatMap(({ items }) => items).find(
      ({ id }) => id === info.menuItemId,
    );
    if (rule) {
      const url = rule.source.key === 'link' ? info.linkUrl : info.pageUrl;
      ContextMenuEvents.debugLog(
        `ContextMenuEvents.onContextMenuClicked:  menuItemId was ${rule.id}.`,
        () => ({
          selectionText: info.selectionText,
          url,
          hostname: rule.source.key === 'select' ? undefined : getHostname(url),
          cookieStoreId,
          parsedCookieStoreId: parseCookieStoreId(
            contextualIdentities,
            cookieStoreId,
          ),
        }),
      );
      const prefix = rule.scope.subs ? '*.' : '';
      if (rule.source.key === 'select') {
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
        ContextMenuEvents.debugLog(
          `ContextMenuEvents.onContextMenuClicked triggered Normal Clean.`,
        );
        StoreUser.store.dispatch(
          cookieCleanup({
            greyCleanup: false,
            ignoreOpenTabs: false,
          }),
        );
        break;
      case ContextMenuEvents.MenuID.CLEAN_OPEN:
        ContextMenuEvents.debugLog(
          `ContextMenuEvents.onContextMenuClicked triggered Clean, include open tabs.`,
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
          ContextMenuEvents.debugLog(
            `ContextMenuEvents.onContextMenuClicked changed Automatic Cleaning value to:  ${info.checked}.`,
          );
          StoreUser.store.dispatch(
            updateSetting({
              name: SettingID.ACTIVE_MODE,
              value: Boolean(info.checked),
            }),
          );
        }
        break;
      case ContextMenuEvents.MenuID.SETTINGS:
        ContextMenuEvents.debugLog(
          `ContextMenuEvents.onContextMenuClicked triggered Open Settings.`,
        );
        await browser.tabs.create({
          index: tab.index + 1,
          url: '/settings/settings.html#tabSettings',
        });
        break;
      default:
        ContextMenuEvents.debugLog(
          `ContextMenuEvents.onContextMenuClicked received unknown menu id: ${info.menuItemId}`,
          () => ({ info, tab }),
          'warn',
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
    ContextMenuEvents.debugLog(
      `background.addNewExpression - Parsed from Right-Click:`,
      () => payload,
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
