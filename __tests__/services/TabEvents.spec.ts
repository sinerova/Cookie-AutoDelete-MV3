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

import { when } from 'jest-when';

import CleanupScheduler from '../../src/services/CleanupScheduler';
import * as BrowserActionService from '../../src/services/BrowserActionService';
import * as Lib from '../../src/services/Libs';
import TabEvents from '../../src/services/TabEvents';
import { SettingID } from '../../src/typings/Enums';
import { addCache, changeSetting, resetSettings, sampleTab } from './fixtures';

// Static class methods are not enumerable, so spy on them explicitly.
const spyScheduler = {
  schedule: jest.spyOn(CleanupScheduler, 'schedule'),
};
const spyBrowserActions: JestSpyObject =
  global.generateSpies(BrowserActionService);
const spyLib: JestSpyObject = global.generateSpies(Lib);
const spyTabEvents: JestSpyObject = global.generateSpies(TabEvents);

jest.useFakeTimers();

class TestTabEvents extends TabEvents {
  public static getTabToDomain() {
    return TabEvents.tabToDomain;
  }
  public static isTabUpdatePending(tabId: number) {
    return TabEvents.pendingTabUpdates.has(tabId);
  }
}

const sampleChangeInfo: browser.tabs.TabChangeInfo = {
  discarded: false,
  favIconUrl: 'sample',
  status: 'loading|complete',
  title: 'newTitle',
  url: 'sampleURL',
};

describe('TabEvents', () => {
  beforeAll(() => {
    when(global.browser.runtime.getManifest)
      .calledWith()
      .mockReturnValue({ version: '0.12.34' } as never);
    when(global.browser.cookies.getAll)
      .calledWith(expect.any(Object))
      .mockResolvedValue([] as never);
    // Required so the actual cleaning functions being awaited won't run.
    when(spyScheduler.schedule)
      .calledWith()
      .mockResolvedValue(undefined as never);
  });

  afterEach(() => {
    jest.runAllTimers();
    jest.clearAllTimers();
    resetSettings();
  });

  describe('getAllCookieActions', () => {
    beforeAll(() => {
      when(global.browser.cookies.getAll)
        .calledWith({ domain: 'cad.invalid' })
        .mockResolvedValue([] as never);
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: 'domain.com',
          partitionKey: {},
          storeId: 'firefox-default',
        })
        .mockResolvedValue([testCookie] as never);
    });

    const testCookie = {
      domain: 'domain.com',
      hostOnly: true,
      httpOnly: true,
      name: 'blah',
      path: '/',
      sameSite: 'no_restriction',
      secure: true,
      session: true,
      storeId: 'firefox-default',
      value: 'test value',
    } as browser.cookies.Cookie;

    it('should do nothing for a page of the browser', async () => {
      await TabEvents.getAllCookieActions({ ...sampleTab, url: 'about:home' });
      expect(global.browser.cookies.getAll).not.toHaveBeenCalled();
      expect(spyBrowserActions.checkIfProtected).not.toHaveBeenCalled();
    });

    it('should work on regular domains', async () => {
      await TabEvents.getAllCookieActions({
        ...sampleTab,
        url: 'http://domain.com',
      });
      expect(spyBrowserActions.checkIfProtected.mock.calls[0][2]).toBe(1);
    });

    it('should count the cookies of a private tab', async () => {
      await TabEvents.getAllCookieActions({
        ...sampleTab,
        cookieStoreId: undefined,
        incognito: true,
        url: 'http://cookie.net',
      });
      expect(global.browser.cookies.getAll).toHaveBeenCalledWith(
        expect.objectContaining({ domain: 'cookie.net', storeId: '1' }),
      );
    });

    it('should filter out CAD browsingDataCleanup cookie from total cookie count', async () => {
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: 'cookie.net',
          partitionKey: {},
          storeId: 'firefox-default',
        })
        .mockResolvedValue([
          testCookie,
          { ...testCookie, name: Lib.CADCOOKIENAME },
        ] as never);
      await TabEvents.getAllCookieActions({
        ...sampleTab,
        url: 'http://cookie.net',
      });
      expect(spyBrowserActions.checkIfProtected.mock.calls[0][2]).toBe(1);
    });

    it('should not show cookie count in non-existent icon in Firefox Android', async () => {
      addCache('platformOs', 'android');
      await TabEvents.getAllCookieActions({
        ...sampleTab,
        url: 'http://domain.com',
      });
      expect(
        spyBrowserActions.showNumberOfCookiesInIcon,
      ).not.toHaveBeenCalled();
    });
  });

  describe('onTabDiscarded', () => {
    it('should do nothing if clean discarded tabs setting is not enabled', () => {
      changeSetting(SettingID.CLEAN_DISCARDED, false);
      TabEvents.onTabDiscarded(0, sampleChangeInfo, sampleTab);
      expect(spyLib.createPartialTabInfo).not.toHaveBeenCalled();
      expect(spyTabEvents.cleanFromTabEvents).not.toHaveBeenCalled();
    });

    it('should do nothing if the tab that was updated is not discarded, even if discardedCleanup was true', () => {
      changeSetting(SettingID.CLEAN_DISCARDED, true);
      TabEvents.onTabDiscarded(0, sampleChangeInfo, sampleTab);
      expect(spyTabEvents.cleanFromTabEvents).not.toHaveBeenCalled();
    });

    it('should trigger cleaning if clean discarded tabs is enabled and changeInfo was discarded', () => {
      changeSetting(SettingID.CLEAN_DISCARDED, true);
      TabEvents.onTabDiscarded(
        0,
        { ...sampleChangeInfo, discarded: true },
        sampleTab,
      );
      expect(spyTabEvents.cleanFromTabEvents).toHaveBeenCalledTimes(1);
    });

    it('should sanitize favIconUrl if debug was enabled', () => {
      changeSetting(SettingID.CLEAN_DISCARDED, true);
      changeSetting(SettingID.DEBUG_MODE, true);
      TabEvents.onTabDiscarded(0, { ...sampleChangeInfo }, sampleTab);
      expect(spyLib.cadLog.mock.calls[0][0].x.changeInfo.favIconUrl).toBe(
        '***',
      );
    });
  });

  describe('onTabUpdate', () => {
    beforeAll(() => {
      when(spyTabEvents.getAllCookieActions)
        .calledWith(expect.anything())
        .mockResolvedValue(undefined as any);
      global.browser.tabs.get.mockImplementation((id: number) =>
        Promise.resolve({ ...sampleTab, id, status: 'complete' }),
      );
    });
    afterAll(() => {
      spyTabEvents.getAllCookieActions.mockRestore();
      global.browser.tabs.get.mockReset();
    });

    it('should do nothing if tab status is not "complete"', () => {
      TabEvents.onTabUpdate(0, sampleChangeInfo, {
        ...sampleTab,
        status: 'loading',
      });
      expect(spyTabEvents.getAllCookieActions).not.toHaveBeenCalled();
    });

    it('should ignore title/favicon-only updates on complete tabs (Chrome)', async () => {
      TabEvents.onTabUpdate(
        0,
        { title: 'New Title' },
        {
          ...sampleTab,
          status: 'complete',
        },
      );
      await jest.runAllTimersAsync();
      expect(spyTabEvents.getAllCookieActions).not.toHaveBeenCalled();
    });

    it('should sanitize favIconUrl if status=complete and debug is true', () => {
      changeSetting(SettingID.DEBUG_MODE, true);
      TabEvents.onTabUpdate(0, sampleChangeInfo, {
        ...sampleTab,
        status: 'complete',
      });
      expect(spyLib.cadLog.mock.calls[0][0].x.changeInfo.favIconUrl).toBe(
        '***',
      );
    });

    it('should not queue getAllCookieActions if one is pending already', async () => {
      changeSetting(SettingID.DEBUG_MODE, true);
      expect(TestTabEvents.isTabUpdatePending(0)).toBe(false);
      TabEvents.onTabUpdate(0, sampleChangeInfo, {
        ...sampleTab,
        status: 'complete',
      });
      expect(TestTabEvents.isTabUpdatePending(0)).toBe(true);
      TabEvents.onTabUpdate(0, sampleChangeInfo, {
        ...sampleTab,
        status: 'complete',
      });
      await jest.runAllTimersAsync();
      expect(spyTabEvents.getAllCookieActions).toHaveBeenCalledTimes(1);
      expect(TestTabEvents.isTabUpdatePending(0)).toBe(false);
    });

    it('should skip the update if the tab closed during the delay', async () => {
      global.browser.tabs.get.mockRejectedValueOnce(new Error('No tab'));
      TabEvents.onTabUpdate(0, sampleChangeInfo, {
        ...sampleTab,
        status: 'complete',
      });
      await jest.runAllTimersAsync();
      expect(spyTabEvents.getAllCookieActions).not.toHaveBeenCalled();
    });

    it('should use the tab as it is after the delay', async () => {
      global.browser.tabs.get.mockResolvedValueOnce({
        ...sampleTab,
        status: 'complete',
        url: 'https://navigated.example',
      });
      TabEvents.onTabUpdate(0, sampleChangeInfo, {
        ...sampleTab,
        status: 'complete',
      });
      await jest.runAllTimersAsync();
      expect(spyTabEvents.getAllCookieActions).toHaveBeenCalledWith(
        expect.objectContaining({ url: 'https://navigated.example' }),
      );
    });

    it('should not drop the update of another tab while one is pending', async () => {
      TabEvents.onTabUpdate(1, sampleChangeInfo, {
        ...sampleTab,
        id: 1,
        status: 'complete',
      });
      TabEvents.onTabUpdate(2, sampleChangeInfo, {
        ...sampleTab,
        id: 2,
        status: 'complete',
      });
      await jest.runAllTimersAsync();
      expect(spyTabEvents.getAllCookieActions).toHaveBeenCalledTimes(2);
    });
  });

  describe('onDomainChange', () => {
    beforeEach(async () => {
      global.browser.storage.session.get.mockResolvedValue({});
      await TabEvents.restore();
      changeSetting(SettingID.CLEAN_DOMAIN_CHANGE, true);
    });
    const open = (url: string, status = 'complete') =>
      TabEvents.onDomainChange(0, sampleChangeInfo, {
        ...sampleTab,
        status,
        url,
      });
    const site = 'https://example.com';

    it('should do nothing if tab.status is not complete', () => {
      open(site, 'loading');
      expect(TestTabEvents.getTabToDomain()).toEqual({});
    });

    it.each([
      ['another site', site, 'http://domain.cad', 'domain.cad', 1],
      ['the same site', site, 'https://www.example.com/a', 'example.com', 0],
      ['a blank page', site, 'about:blank', '', 1],
      ['a site from a blank page', 'about:blank', site, 'example.com', 0],
      ['a site from a new tab', 'chrome://newtab/', site, 'example.com', 0],
      ['an empty url', site, '', 'example.com', 0],
    ])(
      'should clean when a tab goes to %s only if it left a site (%s to %s)',
      (_, from, to, domain, cleanups) => {
        open(from);
        expect(spyTabEvents.cleanFromTabEvents).not.toHaveBeenCalled();
        open(to);
        expect(TestTabEvents.getTabToDomain()[0]).toBe(domain);
        expect(spyTabEvents.cleanFromTabEvents).toHaveBeenCalledTimes(cleanups);
      },
    );

    it('should not clean by default', () => {
      resetSettings();
      open(site);
      open('http://domain.cad');
      expect(TestTabEvents.getTabToDomain()[0]).toBe('domain.cad');
      expect(spyTabEvents.cleanFromTabEvents).not.toHaveBeenCalled();
    });

    it('should mask favIconUrl in the debug log', () => {
      changeSetting(SettingID.DEBUG_MODE, true);
      open(site);
      expect(spyLib.cadLog.mock.calls[0][0].x.changeInfo.favIconUrl).toBe(
        '***',
      );
    });
  });

  describe('cleanFromTabEvents', () => {
    it('should do nothing if activeMode is disabled', async () => {
      await TabEvents.cleanFromTabEvents();
      expect(spyScheduler.schedule).not.toHaveBeenCalled();
    });

    it('should schedule a cleanup when activeMode is enabled', async () => {
      changeSetting(SettingID.ACTIVE_MODE, true);
      changeSetting(SettingID.CLEAN_DELAY, 1);
      await TabEvents.cleanFromTabEvents();
      expect(spyScheduler.schedule).toHaveBeenCalledTimes(1);
    });
  });

  describe('tabToDomain persistence (the background can be suspended)', () => {
    afterEach(() => {
      global.browser.storage.session.get.mockReset();
      global.browser.storage.session.set.mockReset();
    });

    it('should restore the tab to domain map from session storage', async () => {
      global.browser.storage.session.get.mockResolvedValue({
        tabToDomain: { 5: 'restored.com' },
      });
      await TabEvents.restore();
      expect(global.browser.storage.session.get).toHaveBeenCalledWith(
        'tabToDomain',
      );
      expect(TestTabEvents.getTabToDomain()).toEqual({ 5: 'restored.com' });
    });

    it('should save the map when a tab gets its first domain', async () => {
      global.browser.storage.session.get.mockResolvedValue({});
      await TabEvents.restore();
      TabEvents.onDomainChange(3, sampleChangeInfo, {
        ...sampleTab,
        status: 'complete',
      });
      expect(global.browser.storage.session.set).toHaveBeenCalledWith({
        tabToDomain: { 3: 'example.com' },
      });
    });

    it('should skip storage.session.set when an untracked tab closes', async () => {
      global.browser.storage.session.get.mockResolvedValue({});
      await TabEvents.restore();
      global.browser.storage.session.set.mockClear();

      TabEvents.onDomainChangeRemove(999, {
        windowId: 1,
        isWindowClosing: false,
      });
      expect(global.browser.storage.session.set).not.toHaveBeenCalled();

      // Closing a tracked tab still deletes and persists.
      TabEvents.onDomainChange(3, sampleChangeInfo, {
        ...sampleTab,
        status: 'complete',
      });
      global.browser.storage.session.set.mockClear();
      TabEvents.onDomainChangeRemove(3, {
        windowId: 1,
        isWindowClosing: false,
      });
      expect(global.browser.storage.session.set).toHaveBeenCalledTimes(1);
      expect(global.browser.storage.session.set).toHaveBeenCalledWith({
        tabToDomain: {},
      });
    });

    it('should skip debug-only object builders when debug mode is disabled', async () => {
      global.browser.storage.session.get.mockResolvedValue({});
      await TabEvents.restore();
      changeSetting(SettingID.DEBUG_MODE, false);
      changeSetting(SettingID.CLEAN_DISCARDED, true);
      spyLib.createPartialTabInfo.mockClear();
      spyLib.cadLog.mockClear();

      const completeTab = { ...sampleTab, id: 10, status: 'complete' };
      global.browser.tabs.get.mockResolvedValueOnce(completeTab);
      TabEvents.onTabDiscarded(10, sampleChangeInfo, completeTab);
      TabEvents.onTabUpdate(10, sampleChangeInfo, completeTab);
      TabEvents.onDomainChange(10, sampleChangeInfo, completeTab);
      TabEvents.onDomainChangeRemove(10, {
        windowId: 1,
        isWindowClosing: false,
      });

      expect(spyLib.createPartialTabInfo).not.toHaveBeenCalled();
      expect(spyLib.cadLog).not.toHaveBeenCalled();
    });
  });
});
