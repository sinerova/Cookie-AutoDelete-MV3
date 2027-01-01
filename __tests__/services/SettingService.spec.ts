/**
 * Copyright (c) 2022 CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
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

import { when } from 'jest-when';
import * as BrowserActionService from '../../src/services/BrowserActionService';
import ContextualIdentitiesEvents from '../../src/services/ContextualIdentitiesEvents';
import * as Libs from '../../src/services/Libs';
import SettingService from '../../src/services/SettingService';
import * as VisitedSites from '../../src/services/VisitedSites';
import { clearExpressionsUI, updateSettings } from '../../src/redux/Actions';
import { SettingID } from '../../src/typings/Enums';
import {
  addCache,
  changeSetting,
  resetSettings,
  sampleTab,
  store,
} from './fixtures';

const spyBrowserActions: JestSpyObject =
  global.generateSpies(BrowserActionService);

SettingService.init();

const defaultTab = { ...sampleTab, id: 1 };
const importSettings = (settings: Setting[]) =>
  store.dispatch(updateSettings(settings));

describe('SettingService', () => {
  beforeEach(async () => {
    when(global.browser.runtime.getManifest)
      .calledWith()
      .mockReturnValue({ version: '0.12.34' });
    when(global.browser.contextualIdentities.query)
      .calledWith({})
      .mockResolvedValue([] as never);
    when(global.browser.tabs.query)
      .calledWith({ windowType: 'normal' })
      .mockResolvedValue([] as never);
    when(global.browser.tabs.query)
      .calledWith({})
      .mockResolvedValue([] as never);
    when(global.browser.contextMenus.update)
      .calledWith(expect.anything(), expect.anything())
      .mockResolvedValue(null as never);
    when(global.browser.tabs.query)
      .calledWith({ active: true, windowType: 'normal' })
      .mockResolvedValue([
        defaultTab,
        { ...defaultTab, url: 'https://example.com' },
      ] as never);
    // Every test starts with the default settings, already applied.
    resetSettings();
    await SettingService.onSettingsChange();
    jest.clearAllMocks();
  });
  const apply = (name: SettingID, value: Setting['value']) => {
    changeSetting(name, value);
    return SettingService.onSettingsChange();
  };

  describe('onSettingsChange()', () => {
    it('should do nothing if the settings did not change', async () => {
      await SettingService.onSettingsChange();
      expect(spyBrowserActions.checkIfProtected).not.toHaveBeenCalled();
    });
    it('should still refresh the icon when only the lists changed', async () => {
      store.dispatch(clearExpressionsUI());
      await SettingService.onSettingsChange();
      expect(spyBrowserActions.checkIfProtected).toHaveBeenCalledTimes(1);
    });
    it('should initialize ContextualIdentities if recently enabled', async () => {
      const spy = jest.spyOn(ContextualIdentitiesEvents, 'init');
      await apply(SettingID.CONTEXTUAL_IDENTITIES, true);
      expect(spy).toHaveBeenCalledTimes(1);
    });
    it('should de-init ContextualIdentities if recently disabled', async () => {
      const spy = jest.spyOn(ContextualIdentitiesEvents, 'deInit');
      await apply(SettingID.CONTEXTUAL_IDENTITIES, true);
      await apply(SettingID.CONTEXTUAL_IDENTITIES, false);
      expect(spy).toHaveBeenCalledTimes(1);
    });
    it('should remember the pages that are open when a cleanup of site data is enabled', async () => {
      const spy = jest.spyOn(VisitedSites, 'rememberOpenTabs');
      await apply(SettingID.CLEANUP_CACHE, true);
      const [state] = spy.mock.calls.at(-1) as [State];
      expect(state.settings[SettingID.CLEANUP_CACHE].value).toBe(true);
    });
    it('should empty only the cache, with the Cache API in Chrome, when its cleanup is enabled', async () => {
      global.browser.runtime.getURL.mockReturnValueOnce(
        'chrome-extension://id/',
      );
      await apply(SettingID.CLEANUP_CACHE, true);
      expect(global.browser.browsingData.remove.mock.calls).toEqual([
        [{ since: 0 }, { cache: true, cacheStorage: true }],
      ]);
    });
    it('should NOT clean that site data if it was recently enabled and clean site data on enable is false', async () => {
      await apply(SettingID.SITEDATA_EMPTY_ON_ENABLE, false);
      await apply(SettingID.CLEANUP_CACHE, true);
      expect(global.browser.browsingData.remove).not.toHaveBeenCalled();
    });
    it('should keep existing site data when an import enables its cleanup but not cleaning on enable', async () => {
      importSettings([
        { name: SettingID.CLEANUP_LOCALSTORAGE, value: true },
        { name: SettingID.SITEDATA_EMPTY_ON_ENABLE, value: false },
      ]);
      await SettingService.onSettingsChange();
      expect(global.browser.browsingData.remove).not.toHaveBeenCalled();
    });
    it.each([
      ['a wrong value', {}, 'false'],
      [
        'a value that cannot work on Firefox for Android',
        { browserDetect: 'Firefox', platformOs: 'android' },
        true,
      ],
    ])(
      'should not clear existing site data for %s',
      async (_, cache, value) => {
        await SettingService.onSettingsChange();
        Object.entries(cache).forEach(([key, entry]) => addCache(key, entry));
        importSettings([{ name: SettingID.CLEANUP_CACHE, value }]);
        await SettingService.onSettingsChange();
        expect(global.browser.browsingData.remove).not.toHaveBeenCalled();
        expect(store.getState().settings[SettingID.CLEANUP_CACHE].value).toBe(
          false,
        );
        Object.keys(cache).forEach((key) => addCache(key, undefined));
      },
    );
    it('should apply the other changes when existing site data cannot be cleared', async () => {
      const notify = jest
        .spyOn(Libs, 'throwErrorNotification')
        .mockImplementation(() => undefined);
      global.browser.browsingData.remove.mockRejectedValueOnce(
        new Error('test'),
      );
      importSettings([
        { name: SettingID.CLEANUP_CACHE, value: true },
        { name: SettingID.ACTIVE_MODE, value: true },
      ]);
      await SettingService.onSettingsChange();
      expect(spyBrowserActions.setGlobalIcon).toHaveBeenCalledWith(true);
      expect(notify).toHaveBeenCalledTimes(1);
      notify.mockRestore();
    });
    it('should remove the cookie counts from the icons when they are turned off', async () => {
      when(global.browser.tabs.query)
        .calledWith({})
        .mockResolvedValue([defaultTab, { ...defaultTab, id: 2 }] as never);
      await apply(SettingID.NUM_COOKIES_ICON, false);
      expect(global.browser.action.setBadgeText.mock.calls).toEqual([
        [{ tabId: 1, text: '' }],
        [{ tabId: 2, text: '' }],
      ]);
    });
    it('should enable global icon if active mode was recently enabled', async () => {
      await apply(SettingID.ACTIVE_MODE, true);
      expect(spyBrowserActions.setGlobalIcon).toHaveBeenCalledWith(true);
    });
    it('should make global icon greyscale and cancel the pending cleanup if active mode was recently disabled', async () => {
      await apply(SettingID.ACTIVE_MODE, true);
      expect(global.browser.alarms.clear).not.toHaveBeenCalled();
      await apply(SettingID.ACTIVE_MODE, false);
      expect(global.browser.alarms.clear).toHaveBeenCalledTimes(1);
      expect(global.browser.storage.session.remove).toHaveBeenCalledWith(
        'pendingCleanupAt',
      );
      expect(spyBrowserActions.setGlobalIcon).toHaveBeenCalledWith(false);
    });
    it('should finish applying changes on Firefox Android, which has no context menus', async () => {
      const { contextMenus } = global.browser;
      global.browser.contextMenus = undefined;
      changeSetting(SettingID.ACTIVE_MODE, true);
      await apply(SettingID.CONTEXT_MENUS, false);
      global.browser.contextMenus = contextMenus;
      expect(global.console.error).not.toHaveBeenCalled();
      expect(spyBrowserActions.checkIfProtected).toHaveBeenCalledTimes(1);
    });
    it('should remove the context menus when they are turned off, and create them again', async () => {
      const { create, removeAll } = global.browser.contextMenus;
      await apply(SettingID.CONTEXT_MENUS, false);
      expect(removeAll).toHaveBeenCalledTimes(1);
      expect(create).not.toHaveBeenCalled();
      await apply(SettingID.CONTEXT_MENUS, true);
      expect(removeAll).toHaveBeenCalledTimes(2);
      expect(create).toHaveBeenCalled();
    });
  });
});
