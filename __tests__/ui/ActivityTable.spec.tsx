/** @jest-environment jsdom */
import { screen } from '@testing-library/react';
import { prepareCookie } from '../../src/services/cookies';
import type {
  ActivityLog,
  CleanedCookie,
  ListType,
  ReasonClean,
  State,
} from '../../src/types';
import {
  ActivityTable,
  describeReason,
} from '../../src/ui/components/ActivityTable';
import { cookie, fake, rule } from '../helpers';
import { byId, click, renderPage, texts } from './renderPage';

const cleaned = (
  name: string,
  domain = 'example.com',
  reason: ReasonClean = 'reasonCleanNoList',
): CleanedCookie => ({ cookie: prepareCookie(cookie(name, domain)), reason });
const entry = (
  day: number,
  storeIds: ActivityLog['storeIds'] = { default: [cleaned('a')] },
  more: Partial<ActivityLog> = {},
): ActivityLog => ({
  dateTime: new Date(Date.UTC(2025, 0, day)).toISOString(),
  recentlyCleaned: Object.values(storeIds).flat().length,
  siteDataCleaned: false,
  storeIds,
  ...more,
});
const show = (activityLog: ActivityLog[], state: Partial<State> = {}) =>
  renderPage(<ActivityTable />, {}, { activityLog, ...state });
const toggles = () => screen.getAllByText(/notificationContent/);
const details = (toggle: HTMLElement) =>
  byId(String(toggle.getAttribute('aria-controls')));

it.each<[ReasonClean, ListType, string]>([
  ['reasonCADSiteDataCookie', 'WHITE', 'a.com'],
  ['reasonCleanCookieExpired', 'WHITE', 'a.com'],
  ['reasonCleanNoList', 'WHITE', 'a.com'],
  ['reasonCleanGreyList', 'GREY', '*.a.com'],
  ['reasonCleanCookieName', 'GREY', '*.a.com|greyListWordText'],
  ['reasonCleanCookieName', 'WHITE', '*.a.com|whiteListWordText'],
])('describes %s (%s)', (reason, listType, args) => {
  const expression = rule('*.a.com', listType);
  expect(describeReason({ ...cleaned('a', 'a.com', reason), expression })).toBe(
    `${reason}:${args}`,
  );
});

it('says so when nothing was cleaned yet', async () => {
  await show([]);
  expect(screen.getByRole('alert').textContent).toBe(
    'noCleanupLogText noPrivateLogging',
  );
});

it('shows up to a number of entries', async () => {
  const activityLog = Array.from({ length: 5 }, (_, i) => entry(i + 1));
  await renderPage(<ActivityTable limit={3} />, {}, { activityLog });
  expect(toggles()).toHaveLength(3);
});

it('sums up an entry', async () => {
  const cookies = ['a.com', 'b.com', 'a.com'].map((d) => cleaned('x', d));
  await show([
    entry(
      1,
      { default: cookies },
      { browsingDataCleanup: { Cache: ['c.com'] } },
    ),
    entry(2, {}, { siteDataCleaned: true }),
  ]);
  const [first, second] = toggles().map(({ textContent }) => textContent);
  expect(first).toContain('notificationContent:3|3|a.com, b.com, c.com');
  expect(second).toContain('notificationContent:0|0|(Private)');
  // There are no cookies to restore in the second.
  expect(screen.getAllByTitle('restoreText')).toHaveLength(1);
});

it('opens one entry at a time', async () => {
  await show([entry(2), entry(1, { default: [cleaned('b'), cleaned('c')] })]);
  const [first, second] = toggles();
  expect(details(first).childElementCount).toBe(0);
  await click(first);
  expect(details(first).textContent).toBe(
    'example.com (a): reasonCleanNoList:example.com',
  );
  await click(second);
  expect(details(first).childElementCount).toBe(0);
  expect(details(second).textContent).toBe(
    'example.com (b, c): reasonCleanNoList:example.com',
  );
  await click(second);
  expect(details(second).className).not.toContain('show');
});

it('lists the cleaned site data, and names the stores if there are several', async () => {
  const stores = {
    'firefox-container-1': [cleaned('b')],
    'firefox-default': [cleaned('a')],
  };
  const browsingDataCleanup = { Cache: ['a.com', 'b.com'], IndexedDB: [] };
  await show([entry(1, stores, { browsingDataCleanup })], {
    containerNames: { 'firefox-container-1': 'Work' },
  });
  await click(toggles()[0]);
  expect(texts('.alert-info')).toEqual([
    'activityLogSiteDataDomainsText:cacheText|a.com, b.com',
  ]);
  expect(texts('h6')).toEqual([
    'Work (firefox-container-1)',
    '(firefox-default)',
  ]);
});

it('restores the cookies of an entry, and then removes it', async () => {
  const log = entry(1, { default: [cleaned('a'), cleaned('b')] });
  const { sent } = await show([log]);
  await click('restoreText');
  expect(fake().cookies.set).toHaveBeenCalledTimes(2);
  expect(sent()).toEqual([{ dateTime: log.dateTime, type: 'removeActivity' }]);
});

it('keeps an entry that cannot be restored, and says so', async () => {
  jest.useFakeTimers();
  fake().cookies.set.mockRejectedValue(new Error('broken'));
  const { sent } = await show([entry(1)]);
  await click('restoreText');
  expect(takeErrors()).toHaveLength(1);
  expect(fake().notifications.create).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({ message: 'broken' }),
  );
  expect(sent()).toEqual([]);
});

it('removes an entry', async () => {
  const { sent } = await show([entry(1), entry(2)]);
  await click(screen.getAllByTitle('removeActivityLogEntryText')[1]);
  expect(sent()).toEqual([
    { dateTime: entry(2).dateTime, type: 'removeActivity' },
  ]);
  expect(toggles()).toHaveLength(1);
});
