import { onAlarm } from '../../src/services/scheduler';
import {
  onCookieChanged,
  onTabRemoved,
  onTabUpdated,
  restoreTabs,
} from '../../src/services/tabs';
import { getVisitedSites } from '../../src/services/visitedSites';
import type { Settings } from '../../src/settings';
import { cookie, fake, rule, startStore, tab } from '../helpers';

const session = () => fake().storage.session.data;
const isCleanupScheduled = () => 'pendingCleanupAt' in session();
const LOADED = { status: 'complete' };
const badges = () =>
  (
    fake().action.setBadgeText.mock.calls as unknown as [
      { tabId: number; text: string },
    ][]
  ).map(([{ tabId, text }]) => [tabId, text]);

const start = async (settings: Partial<Settings> = {}) => {
  startStore({ activeMode: true, ...settings });
  await restoreTabs();
};

beforeEach(() => {
  jest.useFakeTimers();
  return start();
});
// Runs a cleanup that a test left behind.
afterEach(async () => {
  await onAlarm({ name: 'activeModeAlarm', scheduledTime: 0 });
  await jest.runAllTimersAsync();
});

describe('a tab that goes to another page', () => {
  const site = 'https://example.com';
  it.each([
    ['another site', site, 'http://domain.cad', true],
    ['the same site', site, 'https://www.example.com/a', false],
    ['a blank page', site, 'about:blank', true],
    ['another page of the browser', site, 'about:config', false],
    ['a site from a blank page', 'about:blank', site, false],
    ['a site from a new tab', 'chrome://newtab/', site, false],
  ])('cleans on %s: %s => %s (%p)', async (_, from, to, isCleaned) => {
    await start({ domainChangeCleanup: true });
    await onTabUpdated(1, LOADED, tab(from));
    await onTabUpdated(
      1,
      { status: 'loading' },
      tab(to, { status: 'loading' }),
    );
    expect(isCleanupScheduled()).toBe(false);
    await onTabUpdated(1, LOADED, tab(to));
    expect(isCleanupScheduled()).toBe(isCleaned);
  });

  it('cleans nothing unless that is switched on', async () => {
    await onTabUpdated(1, LOADED, tab(site));
    await onTabUpdated(1, LOADED, tab('http://domain.cad'));
    expect(isCleanupScheduled()).toBe(false);
  });

  it('is still noticed after the background was suspended', async () => {
    await start({ domainChangeCleanup: true });
    await onTabUpdated(1, LOADED, tab(site));
    expect(session().tabToDomain).toEqual({ 1: 'example.com' });
    await restoreTabs();
    await onTabUpdated(1, LOADED, tab('http://domain.cad'));
    expect(isCleanupScheduled()).toBe(true);
  });

  it('is remembered as a visited site as soon as it loads', async () => {
    await start({ localStorageCleanup: true });
    const loading = { status: 'loading' };
    await onTabUpdated(1, loading, tab('http://site.test:81/a', loading));
    expect(getVisitedSites()).toMatchObject([
      { origin: 'http://site.test:81' },
    ]);
  });
});

it.each([
  [true, true, true],
  [true, false, false],
  [false, true, false],
])(
  'a discarded tab cleans (setting %p, discarded %p): %p',
  async (discardedCleanup, discarded, isCleaned) => {
    await start({ discardedCleanup });
    await onTabUpdated(1, { discarded }, tab('https://a.com', { discarded }));
    expect(isCleanupScheduled()).toBe(isCleaned);
  },
);

it('a closed tab cleans and is forgotten', async () => {
  await onTabUpdated(1, LOADED, tab('https://a.com'));
  await onTabRemoved(1);
  expect(session()).toMatchObject({ tabToDomain: {} });
  expect(isCleanupScheduled()).toBe(true);
});

describe('the cookie count', () => {
  it('is updated once a tab has settled, per tab, as it is by then', async () => {
    world.cookies = [cookie('a', 'a.com'), cookie('b', 'b.com')];
    world.tabs = [
      tab('https://a.com', { id: 1 }),
      tab('https://b.com', { id: 2 }),
    ];
    for (const id of [1, 2, 1, 3])
      await onTabUpdated(id, LOADED, tab('https://old.com', { id }));
    await jest.advanceTimersByTimeAsync(749);
    expect(badges()).toEqual([]);
    await jest.advanceTimersByTimeAsync(1);
    // Tab 3 has closed.
    expect(badges()).toEqual([
      [1, '1'],
      [2, '1'],
    ]);
  });

  it('follows the cookies of the active tabs, one time for a burst', async () => {
    world.cookies = [cookie('a', 'a.com'), cookie('b', 'sub.a.com')];
    world.tabs = [
      tab('https://a.com', { id: 1 }),
      tab('https://a.com', { active: false, id: 2 }),
      tab('https://a.com', { id: 3, status: 'loading' }),
      tab('https://b.com', { id: 4 }),
    ];
    onCookieChanged({ cookie: cookie('a', '.a.com') });
    onCookieChanged({ cookie: cookie('b', 'sub.a.com') });
    await jest.advanceTimersByTimeAsync(250);
    expect(badges()).toEqual([[1, '2']]);
  });

  it('follows the cookies of an IPv6 address, which Chrome writes in brackets', async () => {
    world.cookies = [cookie('a', '[::1]')];
    world.tabs = [tab('http://[::1]/')];
    onCookieChanged({ cookie: cookie('a', '[::1]') });
    await jest.advanceTimersByTimeAsync(250);
    expect(badges()).toEqual([[7, '1']]);
  });

  it('is never shown for all tabs at once, by a tab without an id', async () => {
    world.tabs = [tab('https://a.com', { id: undefined })];
    onCookieChanged({ cookie: cookie('a', 'a.com') });
    await jest.advanceTimersByTimeAsync(250);
    expect(fake().action.setTitle).not.toHaveBeenCalled();
  });

  it('is not on the icon when that is off, but still in the title', async () => {
    startStore(
      { showNumOfCookiesInIcon: false },
      { lists: { default: [rule('a.com')] } },
    );
    world.cookies = [cookie('a', 'a.com')];
    world.tabs = [tab('https://a.com')];
    onCookieChanged({ cookie: cookie('a', 'a.com') });
    await jest.advanceTimersByTimeAsync(250);
    expect(badges()).toEqual([]);
    expect(fake().action.setTitle).toHaveBeenCalledWith({
      tabId: 7,
      title: 'Cookie AutoDelete 4.9 [WHITE] (1)',
    });
  });
});
