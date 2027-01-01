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
import type { SettingID } from '../../src/typings/Enums';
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
      await apply('contextualIdentities', true);
      expect(spy).toHaveBeenCalledTimes(1);
    });
    it('should de-init ContextualIdentities if recently disabled', async () => {
      const spy = jest.spyOn(ContextualIdentitiesEvents, 'deInit');
      await apply('contextualIdentities', true);
      await apply('contextualIdentities', false);
      expect(spy).toHaveBeenCalledTimes(1);
    });
    it('should remember the pages that are open when a cleanup of site data is enabled', async () => {
      const spy = jest.spyOn(VisitedSites, 'rememberOpenTabs');
      await apply('cacheCleanup', true);
      const [state] = spy.mock.calls.at(-1) as [State];
      expect(state.settings.cacheCleanup.value).toBe(true);
    });
    it('should empty only the cache, with the Cache API in Chrome, when its cleanup is enabled', async () => {
      global.browser.runtime.getURL.mockReturnValueOnce(
        'chrome-extension://id/',
      );
      await apply('cacheCleanup', true);
      expect(global.browser.browsingData.remove.mock.calls).toEqual([
        [{ since: 0 }, { cache: true, cacheStorage: true }],
      ]);
    });
    it('should NOT clean that site data if it was recently enabled and clean site data on enable is false', async () => {
      await apply('siteDataEmptyOnEnable', false);
      await apply('cacheCleanup', true);
      expect(global.browser.browsingData.remove).not.toHaveBeenCalled();
    });
    it('should keep existing site data when an import enables its cleanup but not cleaning on enable', async () => {
      importSettings([
        { name: 'localStorageCleanup', value: true },
        { name: 'siteDataEmptyOnEnable', value: false },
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
        importSettings([{ name: 'cacheCleanup', value }]);
        await SettingService.onSettingsChange();
        expect(global.browser.browsingData.remove).not.toHaveBeenCalled();
        expect(store.getState().settings.cacheCleanup.value).toBe(false);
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
        { name: 'cacheCleanup', value: true },
        { name: 'activeMode', value: true },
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
      await apply('showNumOfCookiesInIcon', false);
      expect(global.browser.action.setBadgeText.mock.calls).toEqual([
        [{ tabId: 1, text: '' }],
        [{ tabId: 2, text: '' }],
      ]);
    });
    it('should enable global icon if active mode was recently enabled', async () => {
      await apply('activeMode', true);
      expect(spyBrowserActions.setGlobalIcon).toHaveBeenCalledWith(true);
    });
    it('should make global icon greyscale and cancel the pending cleanup if active mode was recently disabled', async () => {
      await apply('activeMode', true);
      expect(global.browser.alarms.clear).not.toHaveBeenCalled();
      await apply('activeMode', false);
      expect(global.browser.alarms.clear).toHaveBeenCalledTimes(1);
      expect(global.browser.storage.session.remove).toHaveBeenCalledWith(
        'pendingCleanupAt',
      );
      expect(spyBrowserActions.setGlobalIcon).toHaveBeenCalledWith(false);
    });
    it('should finish applying changes on Firefox Android, which has no context menus', async () => {
      const { contextMenus } = global.browser;
      global.browser.contextMenus = undefined;
      changeSetting('activeMode', true);
      await apply('contextMenus', false);
      global.browser.contextMenus = contextMenus;
      expect(global.console.error).not.toHaveBeenCalled();
      expect(spyBrowserActions.checkIfProtected).toHaveBeenCalledTimes(1);
    });
    it('should remove the context menus when they are turned off, and create them again', async () => {
      const { create, removeAll } = global.browser.contextMenus;
      await apply('contextMenus', false);
      expect(removeAll).toHaveBeenCalledTimes(1);
      expect(create).not.toHaveBeenCalled();
      await apply('contextMenus', true);
      expect(removeAll).toHaveBeenCalledTimes(2);
      expect(create).toHaveBeenCalled();
    });
  });
});
