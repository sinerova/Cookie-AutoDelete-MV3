import {
  cancelCleanup,
  cleanUp,
  CLEANUP_ALARM,
  onAlarm,
  resumeCleanup,
  scheduleCleanup,
} from '../../src/services/scheduler';
import { store } from '../../src/store';
import { cookie, fake, getState, settle, startStore } from '../helpers';

const NORMAL = { greyCleanup: false, ignoreOpenTabs: false };
const session = () => fake().storage.session.data;
/** Every cleanup asks for the cookie stores once. */
const cleanups = () => fake().cookies.getAllCookieStores.mock.calls.length;
const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);
const texts = () =>
  (
    fake().notifications.create.mock.calls as unknown as [
      string,
      { message: string; title: string },
    ][]
  ).map(([, { message, title }]) => `${title}: ${message}`);

beforeEach(() => {
  jest.useFakeTimers({ now: 1_000_000 });
  startStore({ activeMode: true, showNotificationAfterCleanup: false });
});
afterEach(() => cancelCleanup());

describe('the delayed cleanup', () => {
  it('runs after the delay, with an alarm in case the background sleeps', async () => {
    await scheduleCleanup();
    expect(session().pendingCleanupAt).toBe(1_015_000);
    expect(fake().alarms.create).toHaveBeenCalledWith(CLEANUP_ALARM, {
      when: 1_015_000,
    });
    await pass(14_999);
    expect(cleanups()).toBe(0);
    await pass(1);
    expect(cleanups()).toBe(1);
    expect(session()).toEqual({});
    expect(fake().alarms.clear).toHaveBeenCalledWith(CLEANUP_ALARM);
  });

  it('is not put off by further requests', async () => {
    await scheduleCleanup();
    await pass(10_000);
    await scheduleCleanup();
    expect(fake().alarms.create).toHaveBeenCalledTimes(1);
    await pass(5_000);
    expect(cleanups()).toBe(1);
  });

  it('runs once, whichever of the alarm and the timer comes first', async () => {
    await scheduleCleanup();
    await onAlarm({ name: 'other', scheduledTime: 0 });
    expect(cleanups()).toBe(0);
    // The timer has not run yet.
    jest.setSystemTime(1_015_000);
    await onAlarm({ name: CLEANUP_ALARM, scheduledTime: 1_015_000 });
    expect(cleanups()).toBe(1);
    await pass(20_000);
    expect(cleanups()).toBe(1);
  });

  it('does not run at once when the clock was set back', async () => {
    // More than a timer can wait, and then it would not wait at all.
    session().pendingCleanupAt = Date.now() + 2 ** 31;
    await resumeCleanup();
    await pass(14_999);
    expect(cleanups()).toBe(0);
    await pass(1);
    expect(cleanups()).toBe(1);
  });

  it('is not run early by the alarm of the one before', async () => {
    await scheduleCleanup();
    await pass(15_000);
    await scheduleCleanup();
    await onAlarm({ name: CLEANUP_ALARM, scheduledTime: 1_015_000 });
    expect(cleanups()).toBe(1);
    await pass(15_000);
    expect(cleanups()).toBe(2);
  });

  it('does not run while automatic cleaning is off', async () => {
    await scheduleCleanup();
    store.dispatch({ settings: { activeMode: false }, type: 'updateSettings' });
    await pass(15_000);
    expect(cleanups()).toBe(0);
    expect(session()).toEqual({});
    await scheduleCleanup();
    expect(session()).toEqual({});
  });

  it('runs again if it came due during another one', async () => {
    let finish = () => undefined as void;
    fake().cookies.getAllCookieStores.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve([]);
      }),
    );
    await scheduleCleanup();
    await pass(15_000);
    await scheduleCleanup();
    await pass(15_000);
    expect(cleanups()).toBe(1);
    finish();
    await pass(0);
    expect(cleanups()).toBe(2);
  });

  it('keeps its delay when a late alarm comes during another one', async () => {
    let finish!: () => void;
    fake().cookies.getAllCookieStores.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve([]);
      }),
    );
    await scheduleCleanup();
    await pass(15_000);
    await onAlarm({ name: CLEANUP_ALARM, scheduledTime: 0 });
    await scheduleCleanup();
    finish();
    await pass(14_999);
    expect(cleanups()).toBe(1);
    await pass(1);
    expect(cleanups()).toBe(2);
  });

  it('can be cancelled, even while it is being scheduled', async () => {
    await scheduleCleanup();
    await cancelCleanup();
    const scheduling = scheduleCleanup();
    await cancelCleanup();
    await scheduling;
    await pass(20_000);
    expect(cleanups()).toBe(0);
    expect(session()).toEqual({});
  });
});

describe('after the background was suspended', () => {
  it.each([
    ['nothing was pending', undefined, 0, 0],
    ['it is overdue', 999_000, 1, 1],
    ['it is due later', 1_005_000, 0, 1],
  ])('when %s', async (_, pendingCleanupAt, now, later) => {
    if (pendingCleanupAt) Object.assign(session(), { pendingCleanupAt });
    await resumeCleanup();
    expect(cleanups()).toBe(now);
    await pass(5_000);
    expect(cleanups()).toBe(later);
  });
});

describe('cleanUp', () => {
  it('logs what was cleaned and tells the user', async () => {
    startStore({ localStorageCleanup: true });
    world.cookies = [cookie('a', 'a.com'), cookie('b', 'sub.b.com')];
    await cleanUp(NORMAL);
    await settle();
    expect(getState()).toMatchObject({
      activityLog: [{ recentlyCleaned: 2, siteDataCleaned: true }],
      cookieDeletedCounterSession: 2,
      cookieDeletedCounterTotal: 2,
    });
    expect(texts()).toEqual([
      'CAD 4.9 - notificationTitle: notificationContent:2|2|a.com, sub.b.com ...',
      'CAD 4.9 - notificationTitleSiteData: activityLogSiteDataDomainsText:siteDataText|a.com, sub.b.com',
    ]);
    // They go away after the time of the settings.
    await pass(2_999);
    expect(fake().notifications.clear).not.toHaveBeenCalled();
    await pass(1);
    expect(fake().notifications.clear).toHaveBeenCalledTimes(2);
  });

  it('says nothing when nothing was cleaned, or when that is off', async () => {
    startStore();
    await cleanUp(NORMAL);
    startStore({ showNotificationAfterCleanup: false });
    world.cookies = [cookie('a', 'a.com')];
    await cleanUp(NORMAL);
    expect(texts()).toEqual([]);
    expect(getState().activityLog).toHaveLength(1);
  });
});
