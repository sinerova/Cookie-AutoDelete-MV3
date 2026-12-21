/**
 * @jest-environment jsdom
 *
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import * as CleanupService from '../../src/services/CleanupService';
import { CADCOOKIENAME } from '../../src/services/Libs';
import { ListType, SettingID } from '../../src/typings/Enums';
import { ReduxConstants } from '../../src/typings/ReduxConstants';
import App from '../../src/ui/popup/App';
import * as popupLib from '../../src/ui/popup/popupLib';
import {
  ANDROID,
  CHROME,
  FIREFOX,
  ports,
  renderWithStore,
} from './renderWithStore';

const flash = jest
  .spyOn(popupLib, 'animateFlash')
  .mockImplementation(() => undefined);
const clearSiteData = jest
  .spyOn(CleanupService, 'clearSiteDataForThisDomain')
  .mockResolvedValue(true);
const clearCookies = jest
  .spyOn(CleanupService, 'clearCookiesForThisDomain')
  .mockResolvedValue(true);
const clearLocalStorage = jest
  .spyOn(CleanupService, 'clearLocalStorageForThisDomain')
  .mockResolvedValue(true);
const closeWindow = jest
  .spyOn(window, 'close')
  .mockImplementation(() => undefined);

const tab = (url: string, extra: Partial<browser.tabs.Tab> = {}) =>
  ({
    active: true,
    cookieStoreId: 'firefox-default',
    highlighted: true,
    id: 7,
    incognito: false,
    index: 2,
    pinned: false,
    url,
    windowId: 1,
    ...extra,
  }) as browser.tabs.Tab;

const renderPopup = (
  url = 'https://example.com/',
  options?: Parameters<typeof renderWithStore>[1],
) => renderWithStore(<App initialTab={tab(url)} />, options);

const cleanButtons = () => document.getElementById('cleanButtonContainer');

it('shows Loading until the active tab is known', () => {
  const { container } = renderWithStore(<App initialTab={undefined} />);
  expect(container.textContent).toBe('Loading');
  expect(global.browser.runtime.connect).not.toHaveBeenCalled();
});

describe('site header', () => {
  it.each([
    [false, 'example.com'],
    [true, 'example.com (Work)'],
  ])('with containers %s reads "%s"', (contextualIdentities, header) => {
    renderWithStore(
      <App
        initialTab={tab('https://www.example.com/', {
          cookieStoreId: 'firefox-container-1',
        })}
      />,
      {
        settings: { [SettingID.CONTEXTUAL_IDENTITIES]: contextualIdentities },
        state: { cache: { ...FIREFOX, 'firefox-container-1': 'Work' } },
      },
    );
    expect(document.querySelector('.col')?.textContent).toBe(header);
  });

  it.each([
    ['https://example.com/', ['example.com', '*.example.com']],
    [
      'https://sub.example.co.uk/',
      ['*.example.co.uk', 'sub.example.co.uk', '*.sub.example.co.uk'],
    ],
    ['http://192.168.0.1:8080/', ['192.168.0.1']],
    ['http://[2001:db8::1]/', ['2001:db8::1']],
    ['file:///home/user/page.html', ['file:///home/user']],
  ])('offers to add the hostnames of %s', (url, hostnames) => {
    renderPopup(url);
    const rows = screen
      .getAllByTitle('toGreyListText')
      .map((btn) => btn.closest('.row')?.firstElementChild?.textContent);
    expect(rows).toEqual(hostnames);
  });

  it.each([
    [FIREFOX, 'firefox-private', 'firefox-private'],
    [CHROME, undefined, 'private'],
  ])(
    'adds a site from a private window to the private list',
    (cache, cookieStoreId, storeId) => {
      const { dispatch } = renderWithStore(
        <App
          initialTab={tab('https://example.com/', {
            cookieStoreId,
            incognito: true,
          })}
        />,
        { state: { cache } },
      );
      fireEvent.click(screen.getAllByTitle('toWhiteListText')[0]);
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({ storeId }),
        }),
      );
    },
  );

  it('counts the site cookies the background reports, without its own', async () => {
    global.browser.cookies.getAll.mockResolvedValue([
      { name: 'a' },
      { name: 'b' },
      { name: CADCOOKIENAME },
    ]);
    renderPopup('https://example.com/page');
    expect(ports.map((p) => p.name)).toEqual(['popupCAD_example.com,default']);

    ports[0].send({ cookieUpdated: true });
    await waitFor(() =>
      expect(document.getElementById('CADCookieCount')?.textContent).toBe('2'),
    );
  });

  it('coalesces concurrent cookieUpdated bursts into one follow-up refresh', async () => {
    let resolveFirst!: (cookies: Partial<browser.cookies.Cookie>[]) => void;
    let resolveSecond!: (cookies: Partial<browser.cookies.Cookie>[]) => void;

    global.browser.cookies.getAll
      .mockReturnValueOnce(
        new Promise((r) => {
          resolveFirst = r;
        }),
      )
      .mockReturnValueOnce(
        new Promise((r) => {
          resolveSecond = r;
        }),
      )
      .mockResolvedValueOnce([{ name: 'a' }, { name: 'b' }]);

    renderPopup('https://example.com/page', { state: { cache: CHROME } });

    // Five rapid updates while the first fetch is still in flight.
    for (let i = 0; i < 5; i++) {
      ports[0].send({ cookieUpdated: true });
    }
    await waitFor(() =>
      expect(global.browser.cookies.getAll).toHaveBeenCalledTimes(1),
    );
    // Additional bursts while cookies.getAll is awaiting still coalesce.
    ports[0].send({ cookieUpdated: true });
    expect(global.browser.cookies.getAll).toHaveBeenCalledTimes(1);

    resolveFirst([{ name: 'a' }, { name: 'b' }, { name: 'c' }]);
    await waitFor(() =>
      expect(document.getElementById('CADCookieCount')?.textContent).toBe('3'),
    );
    await waitFor(() =>
      expect(global.browser.cookies.getAll).toHaveBeenCalledTimes(2),
    );

    resolveSecond([{ name: 'a' }]);
    await waitFor(() =>
      expect(document.getElementById('CADCookieCount')?.textContent).toBe('1'),
    );
    expect(global.browser.cookies.getAll).toHaveBeenCalledTimes(2);

    // Subsequent updates after the burst settles run a fresh fetch normally.
    ports[0].send({ cookieUpdated: true });
    await waitFor(() =>
      expect(document.getElementById('CADCookieCount')?.textContent).toBe('2'),
    );
    expect(global.browser.cookies.getAll).toHaveBeenCalledTimes(3);
  });

  it('does not start a queued follow-up refresh after unmount', async () => {
    let resolveFirst!: (cookies: Partial<browser.cookies.Cookie>[]) => void;
    global.browser.cookies.getAll.mockReturnValueOnce(
      new Promise((r) => {
        resolveFirst = r;
      }),
    );

    const { unmount } = renderPopup('https://example.com/page', {
      state: { cache: CHROME },
    });

    ports[0].send({ cookieUpdated: true });
    await waitFor(() =>
      expect(global.browser.cookies.getAll).toHaveBeenCalledTimes(1),
    );
    ports[0].send({ cookieUpdated: true });

    unmount();
    resolveFirst([{ name: 'a' }]);
    await Promise.resolve();
    await Promise.resolve();
    expect(global.browser.cookies.getAll).toHaveBeenCalledTimes(1);
  });
});

describe('toolbar', () => {
  it('toggles active mode and notifications', () => {
    const { dispatch } = renderPopup();

    fireEvent.click(screen.getByTitle('enableAutoDeleteText'));
    expect(dispatch).toHaveBeenLastCalledWith({
      payload: { name: SettingID.ACTIVE_MODE, value: true },
      type: ReduxConstants.UPDATE_SETTING,
    });
    expect(screen.getByTitle('disableAutoDeleteText').textContent).toBe(
      'autoDeleteEnabledText',
    );

    fireEvent.click(screen.getByTitle('toggleNotificationText'));
    expect(dispatch).toHaveBeenLastCalledWith({
      payload: { name: SettingID.NOTIFY_AUTO, value: false },
      type: ReduxConstants.UPDATE_SETTING,
    });
    expect(screen.getByTitle('toggleNotificationText').textContent).toBe(
      'notificationDisabledText',
    );
  });

  it('cleans and flashes the clean button', () => {
    const { dispatch } = renderPopup();
    fireEvent.click(screen.getByTitle('cookieCleanupText'));
    expect(dispatch).toHaveBeenCalledWith({
      payload: { greyCleanup: false, ignoreOpenTabs: false },
      type: ReduxConstants.COOKIE_CLEANUP,
    });
    expect(flash).toHaveBeenCalledWith(cleanButtons(), true);
  });

  it.each([
    ['Firefox', FIREFOX, { cookieStoreId: 'firefox-container-1' }],
    ['Firefox for Android', ANDROID, {}],
    ['Chrome', CHROME, {}],
  ])('opens the settings next to the tab on %s', (_, cache, extra) => {
    renderWithStore(
      <App
        initialTab={tab('https://example.com/', {
          cookieStoreId: 'firefox-container-1',
        })}
      />,
      { state: { cache } },
    );
    fireEvent.click(screen.getByTitle('preferencesText'));
    expect(global.browser.tabs.create).toHaveBeenCalledWith({
      ...extra,
      index: 3,
      url: '/settings/settings.html#tabSettings',
    });
    expect(closeWindow).toHaveBeenCalled();
  });
});

describe('cleaning options', () => {
  it('open from the split toggle and close on any other click', () => {
    renderPopup();
    const toggle = screen
      .getByText('dropdownAdditionalCleaningOptions')
      .closest('button') as HTMLButtonElement;
    const options = document.getElementById('cleanCollapse') as HTMLElement;
    const isOpen = () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      expect(options.classList.contains('show')).toBe(expanded);
      return expanded;
    };
    expect(isOpen()).toBe(false);

    fireEvent.click(toggle);
    expect(isOpen()).toBe(true);
    fireEvent.click(screen.getByText('popupCookieCountText'));
    expect(isOpen()).toBe(false);

    fireEvent.click(toggle);
    fireEvent.click(toggle);
    expect(isOpen()).toBe(false);
  });

  it.each([
    [CHROME, false],
    [FIREFOX, true],
  ])('offer plugin data on %p: %s', (cache, shown) => {
    renderPopup(undefined, { state: { cache } });
    expect(screen.queryByText('manualCleanSiteDataPluginData') !== null).toBe(
      shown,
    );
  });

  it('clean ignoring open tabs', async () => {
    const { dispatch } = renderPopup();
    fireEvent.click(screen.getByText('cleanIgnoringOpenTabsText'));
    expect(dispatch).toHaveBeenCalledWith({
      payload: { greyCleanup: false, ignoreOpenTabs: true },
      type: ReduxConstants.COOKIE_CLEANUP,
    });
    await waitFor(() =>
      expect(flash).toHaveBeenCalledWith(cleanButtons(), true),
    );
  });

  it.each<[string, string[], boolean, boolean]>([
    ['All', ['All'], true, true],
    ['Cache', ['Cache'], false, false],
    ['Cookies', [], true, false],
    ['IndexedDB', ['IndexedDB'], false, false],
    ['LocalStorage', [], false, true],
    ['PluginData', ['PluginData'], false, false],
    ['ServiceWorkers', ['ServiceWorkers'], false, false],
  ])(
    'clean %s through CleanupService',
    async (type, siteDataTypes, cookies, localStorage) => {
      const activeTab = tab('https://example.com/');
      const { store } = renderWithStore(<App initialTab={activeTab} />);
      fireEvent.click(screen.getByText(`manualCleanSiteData${type}`));
      await waitFor(() =>
        expect(flash).toHaveBeenCalledWith(cleanButtons(), true),
      );

      const { cache, settings } = store.getState();
      const state = { cache, settings };
      expect(clearSiteData.mock.calls).toEqual(
        siteDataTypes.map((siteData) => [
          state,
          siteData,
          'example.com',
          false,
        ]),
      );
      expect(clearCookies.mock.calls).toEqual(
        cookies ? [[state, activeTab]] : [],
      );
      expect(clearLocalStorage.mock.calls).toEqual(
        localStorage ? [[state, activeTab]] : [],
      );
    },
  );
});

describe('expressions', () => {
  const lists = {
    default: [
      {
        expression: '*.example.com',
        id: '1',
        listType: ListType.WHITE,
        storeId: 'default',
      },
      {
        expression: 'other.org',
        id: '2',
        listType: ListType.GREY,
        storeId: 'default',
      },
    ],
  };

  it('lists the rules that match the site', () => {
    renderPopup('https://sub.example.com/', { state: { lists } });
    expect(screen.getByDisplayValue('*.example.com')).toBeTruthy();
    expect(screen.queryByDisplayValue('other.org')).toBeNull();
  });

  it('lists no rules for a page without a hostname', () => {
    renderPopup('about:newtab', { state: { lists } });
    expect(screen.getByText('noRulesText')).toBeTruthy();
    expect(screen.queryByDisplayValue('*.example.com')).toBeNull();
    expect(ports).toHaveLength(0);
  });

  it.each([
    ['toGreyListText', ListType.GREY],
    ['toWhiteListText', ListType.WHITE],
  ])('%s adds the hostname of its row', (title, listType) => {
    const { dispatch } = renderPopup('https://example.com/');
    // Rows: example.com, *.example.com
    fireEvent.click(screen.getAllByTitle(title)[1]);
    expect(dispatch).toHaveBeenCalledWith({
      payload: { expression: '*.example.com', listType, storeId: 'default' },
      type: ReduxConstants.ADD_EXPRESSION,
    });
    expect(screen.getByDisplayValue('*.example.com')).toBeTruthy();
  });

  it('adds a local directory as an escaped expression', () => {
    const { dispatch } = renderPopup('file:///home/user/my-docs/page.html');
    fireEvent.click(screen.getByTitle('toWhiteListText'));
    expect(dispatch).toHaveBeenCalledWith({
      payload: {
        expression: 'file:///home/user/my\\-docs',
        listType: ListType.WHITE,
        storeId: 'default',
      },
      type: ReduxConstants.ADD_EXPRESSION,
    });
  });
});

describe('background port', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('reconnects 500 ms after the background went away', () => {
    renderPopup();
    ports[0].close();
    jest.advanceTimersByTime(499);
    expect(ports).toHaveLength(1);
    jest.advanceTimersByTime(1);
    expect(ports.map((p) => p.name)).toEqual([ports[0].name, ports[0].name]);
  });

  it('disconnects on unmount and does not reconnect', () => {
    const { unmount } = renderPopup();
    unmount();
    expect(ports[0].disconnect).toHaveBeenCalled();
    ports[0].close();
    jest.advanceTimersByTime(500);
    expect(ports).toHaveLength(1);
  });

  it('cancels a pending reconnect on unmount', () => {
    const { unmount } = renderPopup();
    ports[0].close();
    unmount();
    jest.advanceTimersByTime(500);
    expect(ports).toHaveLength(1);
  });
});
