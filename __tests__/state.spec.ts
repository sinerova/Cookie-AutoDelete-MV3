import { createState, reduce } from '../src/state';
import { createStore } from '../src/store';
import type { ActivityLog, Change, State } from '../src/types';
import { rule, stateWith } from './helpers';

const apply = (state: State, ...changes: Change[]) =>
  changes.reduce(reduce, state);
const add = (...drafts: (string | object)[]): Change => ({
  expressions: drafts.map((draft) => ({
    expression: typeof draft === 'string' ? draft : '',
    listType: 'WHITE',
    storeId: 'default',
    ...(typeof draft === 'object' && draft),
  })),
  type: 'addExpressions',
});
const texts = (state: State, id = 'default') =>
  (state.lists[id] ?? []).map(({ expression }) => expression);

describe('adding expressions', () => {
  it('sorts white before grey, then by name, and gives each an id', () => {
    const grey = { expression: 'a.com', listType: 'GREY' };
    const state = apply(createState(), add('c.com', grey, ' b.com '));
    expect(texts(state)).toEqual(['b.com', 'c.com', 'a.com']);
    const ids = state.lists.default.map(({ id }) => id);
    expect(new Set(ids).size).toBe(3);
    expect(state.lists.default[0]).toMatchObject({
      cleanSiteData: [],
      cookieNames: [],
      storeId: 'default',
    });
  });

  it('skips those that are in the list, and changes nothing if all are', () => {
    const before = apply(createState(), add('a.com'));
    expect(texts(apply(before, add('b.com', 'a.com', 'b.com')))).toEqual([
      'a.com',
      'b.com',
    ]);
    expect(apply(before, add('a.com', ' a.com '))).toBe(before);
  });

  it('keeps what is in the list, even a duplicate from an old version', () => {
    const [white, grey] = [rule('a.com'), rule('a.com', 'GREY', { id: '2' })];
    const state = stateWith({}, { lists: { default: [white, grey] } });
    const { lists } = apply(state, add('b.com'));
    expect(lists.default).toEqual([white, expect.anything(), grey]);
  });

  it.each([
    ['firefox-container-1', false, 'default'],
    ['firefox-container-1', true, 'firefox-container-1'],
    ['firefox-private', false, 'firefox-private'],
    ['firefox-default', true, 'default'],
  ])(
    'puts those for %s (containers: %p) in the list %s',
    (storeId, contextualIdentities, id) => {
      const state = stateWith({ contextualIdentities });
      const next = apply(state, add({ expression: 'a.com', storeId }));
      expect(Object.keys(next.lists)).toEqual([id]);
      expect(next.lists[id][0].storeId).toBe(id);
    },
  );

  describe('takes what they do not say from the defaults', () => {
    const defaults = {
      cleanAllCookies: false,
      cleanSiteData: ['Cache'],
      expression: '_Default:WHITE',
    };
    const inContainer = { storeId: 'firefox-container-1' };
    const options = (state: State, id = 'default') => {
      const found = state.lists[id].find((r) => r.expression === 'a.com');
      return [found?.cleanAllCookies, found?.cleanSiteData];
    };

    it('of their list type, also when those are added along with them', () => {
      const grey = { expression: 'g.com', listType: 'GREY' };
      const state = apply(createState(), add(defaults, 'a.com', grey));
      expect(options(state)).toEqual([false, ['Cache']]);
      expect(state.lists.default[2].cleanSiteData).toEqual([]);
      // Only for those that come after them.
      expect(options(apply(createState(), add('a.com', defaults)))).toEqual([
        undefined,
        [],
      ]);
    });

    it('but keeps what they do say', () => {
      const draft = { cleanSiteData: [], expression: 'a.com' };
      expect(options(apply(createState(), add(defaults, draft)))).toEqual([
        false,
        [],
      ]);
    });

    it('of the default list for a container without its own', () => {
      const own = { ...defaults, ...inContainer, cleanSiteData: ['IndexedDB'] };
      const a = { expression: 'a.com', ...inContainer };
      const state = stateWith({ contextualIdentities: true });
      const id = inContainer.storeId;
      expect(options(apply(state, add(defaults, a)), id)).toEqual([
        false,
        ['Cache'],
      ]);
      expect(options(apply(state, add(defaults, own, a)), id)).toEqual([
        false,
        ['IndexedDB'],
      ]);
      // Private windows do not share them while containers are off.
      const inPrivate = { expression: 'a.com', storeId: 'firefox-private' };
      const off = apply(createState(), add(defaults, inPrivate));
      expect(options(off, 'firefox-private')).toEqual([undefined, []]);
    });
  });

  it('is fast for thousands at once', () => {
    const many = Array.from({ length: 5000 }, (_, i) => `site${i}.com`);
    const start = performance.now();
    const state = apply(createState(), add(...many), add(...many));
    expect(state.lists.default).toHaveLength(5000);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('changing expressions', () => {
  const [a, b] = [rule('a.com'), rule('b.com')];
  const state = stateWith({}, { lists: { default: [a, b] } });
  const update = (changes: object): Change => ({
    expression: { ...a, ...changes },
    type: 'updateExpression',
  });

  it('keeps the list sorted, without spaces', () => {
    expect(texts(apply(state, update({ expression: ' c.com ' })))).toEqual([
      'b.com',
      'c.com',
    ]);
    expect(texts(apply(state, update({ listType: 'GREY' })))).toEqual([
      'b.com',
      'a.com',
    ]);
  });

  it.each([
    ['a duplicate', update({ expression: ' b.com' })],
    ['one that is gone', update({ id: 'gone' })],
  ])('ignores %s', (_, change) => {
    expect(apply(state, change)).toBe(state);
  });

  it('can still change a rule that has a duplicate from an old version', () => {
    const twins = [rule('a.com'), rule('a.com', 'WHITE', { id: '2' })];
    const old = stateWith({}, { lists: { default: twins } });
    const change = update({ listType: 'GREY' });
    expect(apply(old, change).lists.default?.map((r) => r.listType)).toEqual([
      'WHITE',
      'GREY',
    ]);
  });

  it('removes expressions and lists, and never leaves an empty one', () => {
    const remove = (id: string): Change => ({
      id,
      storeId: 'default',
      type: 'removeExpression',
    });
    expect(apply(state, remove('a.com')).lists).toEqual({ default: [b] });
    expect(apply(state, remove('a.com'), remove('b.com')).lists).toEqual({});
    const removeList = { storeId: 'default', type: 'removeList' } as const;
    expect(apply(state, removeList).lists).toEqual({});
    expect(apply(state, { type: 'clearExpressions' }).lists).toEqual({});
  });
});

describe('the cleanup log', () => {
  const log = (day: number, more: Partial<ActivityLog> = {}): ActivityLog => ({
    dateTime: `day ${day}`,
    recentlyCleaned: 2,
    siteDataCleaned: false,
    storeIds: { default: [] },
    ...more,
  });
  const cleaned = (...args: Parameters<typeof log>): Change => ({
    log: log(...args),
    type: 'cleanedUp',
  });
  const days = (state: State) => state.activityLog.map((l) => l.dateTime);

  it('has the ten latest cleanups, newest first, and counts cookies', () => {
    const changes = Array.from({ length: 12 }, (_, i) => cleaned(i));
    const state = apply(createState(), ...changes);
    expect(days(state)).toHaveLength(10);
    expect(days(state).slice(0, 2)).toEqual(['day 11', 'day 10']);
    expect(state.cookieDeletedCounterTotal).toBe(24);
    const removed = apply(state, {
      dateTime: 'day 11',
      type: 'removeActivity',
    });
    expect(days(removed)[0]).toBe('day 10');
    expect(days(apply(state, { type: 'clearActivities' }))).toEqual([]);
  });

  it('counts the cookies of private windows without logging them', () => {
    const state = apply(createState(), cleaned(1, { storeIds: {} }));
    expect(state).toMatchObject({
      activityLog: [],
      cookieDeletedCounterSession: 2,
    });
  });

  it('stays the same if nothing was cleaned, or when it is off', () => {
    const nothing = cleaned(1, { recentlyCleaned: 0, storeIds: {} });
    const state = createState();
    expect(apply(state, nothing)).toBe(state);
    const off = stateWith({ statLogging: false });
    expect(apply(off, cleaned(1))).toBe(off);
  });
});

it('a new session counts from 0 and learns the platform', () => {
  const state = stateWith(
    { cacheCleanup: true },
    { cookieDeletedCounterSession: 5, cookieDeletedCounterTotal: 9 },
  );
  expect(apply(state, { os: 'android', type: 'sessionStarted' })).toMatchObject(
    {
      cookieDeletedCounterSession: 0,
      cookieDeletedCounterTotal: 9,
      os: 'android',
      settings: { cacheCleanup: false },
    },
  );
});

it('a reset keeps only the platform', () => {
  const state = stateWith(
    { activeMode: true },
    { cookieDeletedCounterTotal: 9, lists: { default: [rule('a.com')] } },
  );
  expect(apply(state, { type: 'resetAll' })).toEqual(createState('linux'));
  const { lists, settings } = apply(state, { type: 'resetSettings' });
  expect(settings).toEqual(createState().settings);
  expect(lists).toBe(state.lists);
});

it('the store only tells of changes, and only those who listen', () => {
  const store = createStore(createState());
  const listener = jest.fn();
  const stop = store.subscribe(listener);
  store.dispatch({ dateTime: 'x', type: 'removeActivity' });
  store.dispatch({ type: 'unknown' } as never);
  store.dispatch(add('a.com'));
  const calls = listener.mock.calls.length;
  store.dispatch(add('a.com'));
  expect(listener).toHaveBeenCalledTimes(calls);
  stop();
  store.dispatch(add('b.com'));
  expect(listener).toHaveBeenCalledTimes(calls);
  expect(texts(store.getState())).toEqual(['a.com', 'b.com']);
});
