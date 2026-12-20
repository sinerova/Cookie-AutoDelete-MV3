/**
 * @jest-environment jsdom
 *
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import * as Libs from '../../src/services/Libs';
import ActivityTable, {
  returnReasonMessages,
} from '../../src/ui/common_components/ActivityTable';
import {
  ListType,
  OpenTabStatus,
  ReasonClean,
  ReasonKeep,
  SettingID,
} from '../../src/typings/Enums';
import { ReduxConstants } from '../../src/typings/ReduxConstants';
import { FIREFOX, renderWithStore } from './renderWithStore';

const cookie = (
  name: string,
  extra: Partial<CookiePropertiesCleanup> = {},
): CookiePropertiesCleanup => ({
  domain: '.example.com',
  expirationDate: 2000000000,
  hostOnly: false,
  hostname: 'example.com',
  httpOnly: true,
  mainDomain: 'example.com',
  name,
  path: '/',
  preparedCookieDomain: 'https://example.com/',
  sameSite: 'lax',
  secure: true,
  session: false,
  storeId: 'firefox-default',
  value: 'secret',
  ...extra,
});

const cleaned = (
  c: CookiePropertiesCleanup,
  reason: ReasonClean | ReasonKeep = ReasonClean.NoMatchedExpression,
): CleanReasonObject => ({
  cached: false,
  cleanCookie: true,
  cookie: c,
  openTabStatus: OpenTabStatus.TabsWasNotIgnored,
  reason,
});

const activity = (
  day: number,
  storeIds: ActivityLog['storeIds'] = { default: [cleaned(cookie('a'))] },
  extra: Partial<ActivityLog> = {},
): ActivityLog => ({
  dateTime: new Date(Date.UTC(2025, 0, day)).toString(),
  recentlyCleaned: Object.values(storeIds).flat().length,
  siteDataCleaned: false,
  storeIds,
  ...extra,
});

describe('returnReasonMessages', () => {
  const describeReason = (
    reason: ReasonClean | ReasonKeep,
    expression?: Expression,
  ) =>
    returnReasonMessages({
      ...cleaned(
        cookie('a', { hostname: 'sub.example.com', mainDomain: 'example.com' }),
        reason,
      ),
      expression,
    });

  it.each([
    ReasonClean.CADSiteDataCookie,
    ReasonClean.CADSiteDataCookieRestart,
    ReasonClean.ExpiredCookie,
    ReasonClean.ExpiredCookieRestart,
    ReasonClean.NoMatchedExpression,
    ReasonClean.StartupNoMatchedExpression,
  ])('should describe %s with the hostname', (reason) => {
    expect(describeReason(reason)).toBe(`${reason}:sub.example.com`);
  });

  it.each([
    [ReasonKeep.OpenTabs, ListType.WHITE, 'reasonKeepOpenTab:example.com'],
    [
      ReasonClean.StartupCleanupAndGreyList,
      ListType.GREY,
      'reasonCleanGreyList:*.example.com',
    ],
    [
      ReasonKeep.MatchedExpression,
      ListType.WHITE,
      'reasonKeep:*.example.com|whiteListWordText',
    ],
    [
      ReasonClean.MatchedExpressionButNoCookieName,
      ListType.GREY,
      'reasonCleanCookieName:*.example.com|greyListWordText',
    ],
  ])('should describe %s (%s list)', (reason, listType, message) => {
    const expression = {
      expression: '*.example.com',
      listType,
      storeId: 'default',
    };
    expect(describeReason(reason, expression)).toBe(message);
  });
});

describe('ActivityTable', () => {
  const notifyError = jest
    .spyOn(Libs, 'throwErrorNotification')
    .mockImplementation(() => undefined);
  const toggles = () => screen.getAllByText(/notificationContent/);
  const panelOf = (toggle: HTMLElement) =>
    document.getElementById(
      toggle.getAttribute('aria-controls') as string,
    ) as HTMLElement;

  it('says so when nothing was cleaned yet', () => {
    renderWithStore(<ActivityTable />);
    expect(screen.getByRole('alert').textContent).toBe(
      'noCleanupLogText noPrivateLogging',
    );
  });

  it.each([
    [undefined, 10],
    [3, 3],
  ])('shows up to numberToShow=%s entries', (numberToShow, shown) => {
    const activityLog = Array.from({ length: 12 }, (_, i) => activity(i + 1));
    renderWithStore(<ActivityTable numberToShow={numberToShow} />, {
      state: { activityLog },
    });
    expect(screen.getAllByTitle('removeActivityLogEntryText')).toHaveLength(
      shown,
    );
  });

  it('summarizes an entry without cookies as private and offers no restore', () => {
    renderWithStore(<ActivityTable />, {
      state: { activityLog: [activity(1, {}, { siteDataCleaned: true })] },
    });
    expect(toggles()[0].textContent).toContain(
      'notificationContent:0|0|(Private)',
    );
    expect(screen.queryByTitle('restoreText')).toBeNull();
  });

  it('does not render the details of a collapsed entry', () => {
    renderWithStore(<ActivityTable />, {
      state: { activityLog: [activity(1)] },
    });
    const [toggle] = toggles();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    const panel = panelOf(toggle);
    expect(panel.className).toBe('collapse');
    expect(panel.childElementCount).toBe(0);
  });

  it('opens one entry at a time', () => {
    renderWithStore(<ActivityTable />, {
      state: {
        activityLog: [
          activity(2),
          activity(1, { default: [cleaned(cookie('b'))] }),
        ],
      },
    });
    const [first, second] = toggles();

    fireEvent.click(first);
    expect(first.getAttribute('aria-expanded')).toBe('true');
    expect(panelOf(first).className).toBe('collapse show');
    expect(panelOf(first).textContent).toBe(
      'example.com (a): reasonCleanNoList:example.com',
    );

    fireEvent.click(second);
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(panelOf(first).childElementCount).toBe(0);
    expect(panelOf(second).textContent).toBe(
      'example.com (b): reasonCleanNoList:example.com',
    );

    fireEvent.click(second);
    expect(panelOf(second).childElementCount).toBe(0);
  });

  it('lists the cleaned site data of an entry', () => {
    const log = activity(1, undefined, {
      browsingDataCleanup: { Cache: ['a.com', 'b.com'], IndexedDB: [] },
    });
    renderWithStore(<ActivityTable />, { state: { activityLog: [log] } });
    fireEvent.click(toggles()[0]);
    const info = document.querySelectorAll('.alert-info');
    expect(Array.from(info, (el) => el.textContent)).toEqual([
      'activityLogSiteDataDomainsText:cacheText|a.com, b.com',
    ]);
  });

  it.each([
    [
      'containers are on',
      true,
      ['firefox-container-1'],
      ['Work (firefox-container-1)'],
    ],
    [
      'several stores were cleaned',
      false,
      ['default', 'firefox-container-1'],
      ['(default)', 'Work (firefox-container-1)'],
    ],
    ['one store was cleaned', false, ['default'], []],
  ])(
    'names the cookie stores when %s',
    (_, contextualIdentities, storeIds, headers) => {
      const log = activity(
        1,
        Object.fromEntries(storeIds.map((id) => [id, [cleaned(cookie(id))]])),
      );
      renderWithStore(<ActivityTable />, {
        settings: { [SettingID.CONTEXTUAL_IDENTITIES]: contextualIdentities },
        state: {
          activityLog: [log],
          cache: { ...FIREFOX, 'firefox-container-1': 'Work' },
        },
      });
      fireEvent.click(toggles()[0]);
      const h6 = document.querySelectorAll('h6');
      expect(Array.from(h6, (el) => el.textContent)).toEqual(headers);
    },
  );

  it('restores the cookies it can, then removes the entry', async () => {
    const set: jest.Mock = global.browser.cookies.set;
    set.mockResolvedValue({});
    const log = activity(1, {
      default: [
        cleaned(cookie('plain')),
        cleaned(cookie('__Host-id')),
        cleaned(cookie('hostOnly', { hostOnly: true })),
        cleaned(cookie('local', { preparedCookieDomain: 'file:///home/' })),
        cleaned(cookie('blank', { preparedCookieDomain: ' ' })),
      ],
    });
    const { dispatch } = renderWithStore(<ActivityTable />, {
      settings: { [SettingID.DEBUG_MODE]: true },
      state: { activityLog: [log] },
    });

    fireEvent.click(screen.getByTitle('restoreText'));
    await waitFor(() =>
      expect(dispatch).toHaveBeenCalledWith({
        payload: log,
        type: ReduxConstants.REMOVE_ACTIVITY_LOG,
      }),
    );
    expect(set.mock.calls.map(([c]) => [c.name, c.domain])).toEqual([
      ['plain', '.example.com'],
      ['__Host-id', undefined],
      ['hostOnly', undefined],
    ]);
    expect(set).toHaveBeenNthCalledWith(1, {
      domain: '.example.com',
      expirationDate: 2000000000,
      httpOnly: true,
      name: 'plain',
      path: '/',
      sameSite: 'lax',
      secure: true,
      storeId: 'firefox-default',
      url: 'https://example.com/',
      value: 'secret',
    });
    // Debug logging masks the cookie values.
    const logged = JSON.stringify([
      global.console.debug.mock.calls,
      global.console.warn.mock.calls,
    ]);
    expect(logged).toContain('plain');
    expect(logged).not.toContain('secret');
    expect(screen.getByText(/noCleanupLogText/)).toBeTruthy();
  });

  it('reports a failed restore and keeps the entry', async () => {
    const failure = new Error('set failed');
    global.browser.cookies.set.mockRejectedValue(failure);
    const { dispatch } = renderWithStore(<ActivityTable />, {
      state: { activityLog: [activity(1)] },
    });

    fireEvent.click(screen.getByTitle('restoreText'));
    await waitFor(() =>
      expect(global.console.error).toHaveBeenCalledWith(failure),
    );
    global.console.error.mockClear();
    expect(notifyError).toHaveBeenCalledWith(failure, 3);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('removes an entry', () => {
    const log = activity(1);
    const { dispatch } = renderWithStore(<ActivityTable />, {
      state: { activityLog: [log] },
    });
    fireEvent.click(screen.getByTitle('removeActivityLogEntryText'));
    expect(dispatch).toHaveBeenCalledWith({
      payload: log,
      type: ReduxConstants.REMOVE_ACTIVITY_LOG,
    });
    expect(screen.getByText(/noCleanupLogText/)).toBeTruthy();
  });

  it('caches entry summaries across accordion toggles and store updates', () => {
    const firstStoreIds: ActivityLog['storeIds'] = {
      default: [
        cleaned(cookie('a', { hostname: 'alpha.example.com' })),
        cleaned(cookie('b', { hostname: 'beta.example.com' })),
      ],
    };
    const readStoreIds = jest.fn(() => firstStoreIds);
    const firstLog = activity(2, firstStoreIds);
    Object.defineProperty(firstLog, 'storeIds', {
      configurable: true,
      enumerable: true,
      get: readStoreIds,
    });
    const secondLog = activity(1, {
      default: [cleaned(cookie('c', { hostname: 'gamma.example.com' }))],
    });

    const { unmount } = renderWithStore(<ActivityTable />, {
      state: { activityLog: [firstLog, secondLog] },
    });
    expect(readStoreIds).toHaveBeenCalledTimes(1);
    expect(toggles()[0].textContent).toContain(
      'notificationContent:2|2|alpha.example.com, beta.example.com',
    );

    // Expanding and collapsing a sibling entry must not rescan firstLog.
    fireEvent.click(toggles()[1]);
    fireEvent.click(toggles()[1]);
    expect(readStoreIds).toHaveBeenCalledTimes(1);
    expect(toggles()[0].textContent).toContain(
      'notificationContent:2|2|alpha.example.com, beta.example.com',
    );

    // Removing another entry updates Redux state without rescanning firstLog.
    fireEvent.click(screen.getAllByTitle('removeActivityLogEntryText')[1]);
    expect(readStoreIds).toHaveBeenCalledTimes(1);
    expect(toggles()).toHaveLength(1);
    unmount();

    // A new ActivityLog computes its own summary while firstLog stays cached.
    const thirdLog = activity(3, {
      default: [cleaned(cookie('d', { hostname: 'delta.example.com' }))],
    });
    renderWithStore(<ActivityTable />, {
      state: { activityLog: [thirdLog, firstLog] },
    });
    expect(readStoreIds).toHaveBeenCalledTimes(1);
    expect(toggles()[0].textContent).toContain(
      'notificationContent:1|1|delta.example.com',
    );
    expect(toggles()[1].textContent).toContain(
      'notificationContent:2|2|alpha.example.com, beta.example.com',
    );
  });
});
