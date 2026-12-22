/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */
import { initialState } from '../../src/redux/State';
import {
  checkIfProtected,
  iconPath,
  setGlobalIcon,
  showNumberOfCookiesInIcon,
  showNumberOfCookiesInTitle,
} from '../../src/services/BrowserActionService';
import { ListType, SettingID } from '../../src/typings/Enums';

describe('BrowserActionService', () => {
  beforeEach(() => {
    global.browser.runtime.getURL.mockImplementation(
      (path: string) => `chrome-extension://id/${path}`,
    );
    global.browser.runtime.getManifest.mockReturnValue({
      name: 'Cookie AutoDelete',
      version: '4.1.0',
    });
    global.browser.tabs.query.mockResolvedValue([{ id: 7 }] as never);
    global.browser.action.setIcon.mockImplementation(
      (_details: unknown, callback?: () => void) => {
        callback?.();
        return Promise.resolve();
      },
    );
  });

  it('iconPath() gives the full extension URL, which Chrome needs in a service worker in a subfolder', () => {
    expect(iconPath()).toBe('chrome-extension://id/icons/icon_48.png');
    expect(iconPath('_greyscale')).toBe(
      'chrome-extension://id/icons/icon_48_greyscale.png',
    );
  });

  it('setGlobalIcon() never passes a relative path to action.setIcon', async () => {
    await setGlobalIcon(false);
    const paths = global.browser.action.setIcon.mock.calls.map(
      (c: [{ path: { 48: string } }]) => c[0].path[48],
    );
    expect(paths).toHaveLength(2);
    paths.forEach((p: string) =>
      expect(p).toBe('chrome-extension://id/icons/icon_48_greyscale.png'),
    );
  });

  it('showNumberOfCookiesInTitle() resets count back to 0 when cookies drop to zero', async () => {
    global.browser.action.getTitle.mockResolvedValue(
      'Cookie AutoDelete 4.1.0 [NO LIST] (5)',
    );
    await showNumberOfCookiesInTitle({ id: 7 } as browser.tabs.Tab, {
      cookieLength: 0,
      listType: 'NO LIST',
    });
    expect(global.browser.action.setTitle).toHaveBeenCalledWith({
      tabId: 7,
      title: 'Cookie AutoDelete 4.1.0 [NO LIST] (0)',
    });
  });

  it('showNumberOfCookiesInTitle() reads the current title only when it needs a part of it', async () => {
    global.browser.action.getTitle.mockResolvedValue(
      'Cookie AutoDelete 4.1.0 [GREY] (5)',
    );
    const tab = { id: 7 } as browser.tabs.Tab;
    await showNumberOfCookiesInTitle(tab, {
      cookieLength: 2,
      listType: 'WHITE',
    });
    expect(global.browser.action.getTitle).not.toHaveBeenCalled();
    expect(global.browser.action.setTitle).toHaveBeenLastCalledWith({
      tabId: 7,
      title: 'Cookie AutoDelete 4.1.0 [WHITE] (2)',
    });

    await showNumberOfCookiesInTitle(tab, { cookieLength: 2 });
    expect(global.browser.action.getTitle).toHaveBeenCalledTimes(1);
    expect(global.browser.action.setTitle).toHaveBeenLastCalledWith({
      tabId: 7,
      title: 'Cookie AutoDelete 4.1.0 [GREY] (2)',
    });

    await showNumberOfCookiesInTitle(tab, { listType: 'WHITE' });
    expect(global.browser.action.getTitle).toHaveBeenCalledTimes(2);
    expect(global.browser.action.setTitle).toHaveBeenLastCalledWith({
      tabId: 7,
      title: 'Cookie AutoDelete 4.1.0 [WHITE] (5)',
    });
  });

  describe('when a tab closes before its icon and badge are updated', () => {
    const closed = () => Promise.reject(new Error('No tab with id: 7.'));
    const unhandled = jest.fn();
    const lastError = jest.fn();

    beforeEach(() => {
      process.on('unhandledRejection', unhandled);
      Object.defineProperty(global.browser.runtime, 'lastError', {
        configurable: true,
        get: lastError,
      });
      const { action } = global.browser;
      action.setBadgeText.mockImplementation(closed);
      action.setBadgeTextColor.mockImplementation(closed);
      action.setBadgeBackgroundColor.mockImplementation(closed);
    });

    afterEach(() => {
      process.off('unhandledRejection', unhandled);
      delete global.browser.runtime.lastError;
      const { action } = global.browser;
      action.setBadgeText.mockReset();
      action.setBadgeTextColor.mockReset();
      action.setBadgeBackgroundColor.mockReset();
    });

    const updateTab = async () => {
      const tab = { id: 7, url: 'https://a.com' } as browser.tabs.Tab;
      showNumberOfCookiesInIcon(tab, 1);
      await checkIfProtected(
        {
          ...initialState,
          settings: {
            ...initialState.settings,
            [SettingID.ACTIVE_MODE]: {
              name: SettingID.ACTIVE_MODE,
              value: true,
            },
          },
        },
        tab,
        1,
      );
      await setGlobalIcon(true);
      // Unhandled rejections are reported once the pending promises have settled.
      await new Promise((resolve) => setTimeout(resolve, 0));
    };

    it('should report nothing in Chrome, which needs a callback that reads lastError', async () => {
      await updateTab();
      const tabIcons = global.browser.action.setIcon.mock.calls.filter(
        (c: [{ tabId?: number }]) => c[0].tabId === 7,
      );
      expect(tabIcons).toHaveLength(2);
      expect(lastError).toHaveBeenCalledTimes(2);
      expect(unhandled).not.toHaveBeenCalled();
    });

    it('should report nothing in Firefox, which accepts no callback', async () => {
      global.browser.runtime.getURL.mockImplementation(
        (path: string) => `moz-extension://id/${path}`,
      );
      global.browser.action.setIcon.mockImplementation(
        (details: { tabId?: number }) =>
          details.tabId === undefined ? Promise.resolve() : closed(),
      );
      await updateTab();
      global.browser.action.setIcon.mock.calls.forEach((c: unknown[]) =>
        expect(c).toHaveLength(1),
      );
      expect(unhandled).not.toHaveBeenCalled();
    });
  });

  describe('checkIfProtected() badge color', () => {
    // Automatic cleaning off, so only the badge color is set.
    const state: State = {
      ...initialState,
      lists: {
        default: [
          { expression: 'white.com', listType: ListType.WHITE, storeId: '' },
          { expression: 'grey.com', listType: ListType.GREY, storeId: '' },
        ],
      },
      settings: {
        ...initialState.settings,
        [SettingID.ACTIVE_MODE]: { name: SettingID.ACTIVE_MODE, value: false },
      },
    };
    const badgeColorFor = async (url: string, cookieLength?: number) => {
      global.browser.action.getTitle.mockResolvedValue('');
      await checkIfProtected(
        state,
        { id: 7, url, cookieStoreId: 'default' } as browser.tabs.Tab,
        cookieLength,
      );
      return global.browser.action.setBadgeBackgroundColor.mock.calls[0][0]
        .color;
    };

    it.each(['about:newtab', 'chrome://newtab/'])(
      'should not show the first expression of the list for %s',
      async (url) => {
        await badgeColorFor(url);
        expect(global.browser.action.setTitle).toHaveBeenCalledWith(
          expect.objectContaining({
            title: expect.stringContaining('[NO LIST]'),
          }),
        );
      },
    );

    it.each([
      ['a white listed site', 'https://white.com', 3, 'blue'],
      ['a grey listed site', 'https://grey.com', 3, '#e6a32e'],
      ['an unlisted site with cookies', 'https://other.com', 3, 'red'],
      ['an unlisted site without cookies', 'https://other.com', 0, 'blue'],
      ['a blank tab', 'about:newtab', undefined, 'blue'],
    ])('should color %s %s', async (_, url, cookieLength, color) => {
      expect(await badgeColorFor(url, cookieLength)).toBe(color);
    });
  });
});
