/**
 * Copyright (c) 2020-2022 Kenneth Tran and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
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

import CleanupScheduler from './CleanupScheduler';
import StoreUser from './StoreUser';
import ContextualIdentitiesEvents from './ContextualIdentitiesEvents';
import { validateSettings } from '../redux/Actions';
import {
  browsingDataTypes,
  cadLog,
  detectBrowser,
  SITEDATATYPES,
  siteDataToBrowser,
  throwErrorNotification,
} from './Libs';
import {
  checkIfProtected,
  setGlobalIcon,
  showNumberOfCookiesInIcon,
} from './BrowserActionService';
import ContextMenuEvents from './ContextMenuEvents';
import { rememberOpenTabs } from './VisitedSites';
import { SettingID } from '../typings/Enums';

export default class SettingService extends StoreUser {
  public static init(): void {
    SettingService.current = StoreUser.store.getState().settings;
    SettingService.currentLists = StoreUser.store.getState().lists;
  }

  public static onSettingsChange(): Promise<void> {
    // First, so that nothing acts on a value that is wrong or cannot work here. A
    // correction changes the store, which calls this again with the right values.
    if (StoreUser.store.getState().settings !== SettingService.current) {
      StoreUser.store.dispatch(validateSettings());
    }
    const previous = SettingService.current;
    const { lists, settings } = StoreUser.store.getState();
    const listsChanged = lists !== SettingService.currentLists;
    SettingService.currentLists = lists;
    // Most state changes (cookie counters, activity log, ...) touch neither.
    if (settings === previous) {
      // A changed list (also by a reset or an import) can change the icon.
      if (!listsChanged) return SettingService.queue;
      return SettingService.enqueue(() =>
        checkIfProtected(StoreUser.store.getState()),
      );
    }
    SettingService.current = settings;
    return SettingService.enqueue(() =>
      SettingService.applyChanges(previous, settings),
    );
  }

  /** Runs each change after the previous one, so a slow one is never overtaken. */
  private static enqueue(task: () => Promise<void>): Promise<void> {
    SettingService.queue = SettingService.queue.then(task).catch((e) => {
      // eslint-disable-next-line no-console
      console.error('SettingService failed to apply a settings change', e);
    });
    return SettingService.queue;
  }

  private static async applyChanges(
    previous: MapToSettingObject,
    settings: MapToSettingObject,
  ): Promise<void> {
    const debug = Boolean(settings[SettingID.DEBUG_MODE]?.value);

    // Container Mode Changes
    if (
      SettingService.hasChanged(
        previous,
        settings,
        SettingID.CONTEXTUAL_IDENTITIES,
      )
    ) {
      if (settings[SettingID.CONTEXTUAL_IDENTITIES]?.value) {
        await ContextualIdentitiesEvents.init();
      } else {
        await ContextualIdentitiesEvents.deInit();
      }
    }

    // BrowsingData Settings Check
    for (const siteData of SITEDATATYPES) {
      const sd = `${siteDataToBrowser(siteData)}Cleanup`;
      if (
        (previous[sd] === undefined || !previous[sd].value) &&
        settings[sd]?.value
      ) {
        if (settings[SettingID.SITEDATA_EMPTY_ON_ENABLE]?.value === false) {
          cadLog(
            {
              msg: `${siteData} setting activated, but Empty Site Data on Enable is false. Existing site data kept.`,
              type: 'info',
            },
            debug,
          );
          continue;
        }
        try {
          await browser.browsingData.remove(
            { since: 0 },
            browsingDataTypes(siteData, detectBrowser()),
          );
        } catch (e) {
          // The changes below must still be applied.
          cadLog(
            {
              msg: `${siteData} setting activated, but the existing ${siteData} could not be cleared.`,
              type: 'error',
              x: e,
            },
            true,
          );
          if (e instanceof Error) {
            throwErrorNotification(
              e,
              Number(settings[SettingID.NOTIFY_DURATION].value),
            );
          }
          continue;
        }
        cadLog(
          {
            msg: `${siteData} setting activated.  All previous ${siteData} has been cleared for a clean slate.`,
            type: 'info',
          },
          debug,
        );
      }
    }

    // Active Mode (Automatic Cleanup) changes
    if (SettingService.hasChanged(previous, settings, SettingID.ACTIVE_MODE)) {
      const active = Boolean(settings[SettingID.ACTIVE_MODE]?.value);
      if (!active) {
        await CleanupScheduler.cancel();
      }
      await setGlobalIcon(active);
      ContextMenuEvents.updateMenuItemCheckbox(
        ContextMenuEvents.MenuID.ACTIVE_MODE,
        active,
      );
    }

    // Context Menu Changes
    if (
      SettingService.hasChanged(previous, settings, SettingID.CONTEXT_MENUS)
    ) {
      if (settings[SettingID.CONTEXT_MENUS]?.value) {
        await ContextMenuEvents.menuRebuild();
      } else {
        await ContextMenuEvents.menuClear();
      }
    }

    // Cookie counts that are already shown stay until their tab navigates.
    if (
      SettingService.hasChanged(
        previous,
        settings,
        SettingID.NUM_COOKIES_ICON,
      ) &&
      !settings[SettingID.NUM_COOKIES_ICON]?.value
    ) {
      const tabs = await browser.tabs.query({});
      tabs.forEach((tab) => showNumberOfCookiesInIcon(tab, 0));
    }

    await checkIfProtected(StoreUser.store.getState());

    // What is cleaned may have changed, also for the pages that are open.
    await rememberOpenTabs(StoreUser.store.getState());
  }

  private static hasChanged(
    prev: MapToSettingObject,
    next: MapToSettingObject,
    s: SettingID,
  ): boolean {
    return prev[s]?.value !== next[s]?.value;
  }

  protected static current: MapToSettingObject;
  protected static currentLists: StoreIdToExpressionList | undefined;
  private static queue: Promise<void> = Promise.resolve();
}
