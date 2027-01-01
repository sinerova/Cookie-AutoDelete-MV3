import { readState, toSavedState } from '../src/savedState';
import { createState } from '../src/state';
import { rule, stateWith } from './helpers';

const read = (saved: object, log?: unknown) =>
  readState(JSON.stringify(saved), log);

it('reads what it saved', () => {
  const state = stateWith(
    { activeMode: true, theme: 'dark' },
    {
      containerNames: { 'firefox-container-1': 'Work' },
      cookieDeletedCounterTotal: 7,
      lists: { default: [rule('a.com')] },
    },
  );
  expect(readState(toSavedState(state), undefined)).toEqual(state);
});

it('saves settings in the form that every version reads', () => {
  const { settings } = JSON.parse(toSavedState(createState()));
  expect(settings.delayBeforeClean).toEqual({
    name: 'delayBeforeClean',
    value: 15,
  });
});

it('reads the state of an older version', () => {
  const log = [{ dateTime: 'x', storeIds: {} }];
  const state = read({
    activityLog: log,
    cache: {
      browserDetect: 'Firefox',
      browserInfo: { version: '140' },
      'firefox-container-1': 'Work',
      platformOs: 'linux',
    },
    cookieDeletedCounterTotal: 7,
    lists: {
      default: [
        {
          cleanLocalStorage: true,
          cleanSiteData: ['Cache', 'PluginData'],
          // An edit could leave spaces.
          expression: ' 10.0.0.0/8 ',
          id: '1',
          listType: 'GREY',
          storeId: 'default',
        },
      ],
    },
    settings: {
      activeMode: { id: 9, name: 'activeMode', value: true },
      pluginDataCleanup: { name: 'pluginDataCleanup', value: true },
    },
  });
  expect(state).toEqual({
    ...createState('linux'),
    activityLog: log,
    containerNames: { 'firefox-container-1': 'Work' },
    cookieDeletedCounterTotal: 7,
    lists: {
      default: [
        {
          cleanSiteData: ['Cache'],
          expression: '10.0.0.0/8',
          id: '1',
          listType: 'GREY',
          storeId: 'default',
        },
      ],
    },
    settings: { ...createState('linux').settings, activeMode: true },
  });
  // Later versions save the log on its own.
  expect(read({ activityLog: log }, []).activityLog).toEqual([]);
});

it.each([undefined, '{', '[]', 'null', '7'])(
  'starts afresh from %p',
  (json) => {
    expect(readState(json, undefined)).toEqual(createState());
  },
);

it('loses only what is damaged', () => {
  const good = { dateTime: 'x', storeIds: {} };
  const state = read({
    activityLog: [{ dateTime: 'y' }, null, good],
    cookieDeletedCounterTotal: 'many',
    lists: { a: 'text', default: [{ id: '1' }, null, { expression: 'a.com' }] },
    settings: { activeMode: null, debugMode: { value: true } },
  });
  expect(state.activityLog).toEqual([good]);
  expect(state.cookieDeletedCounterTotal).toBe(0);
  // An empty list would show up in the settings.
  expect(Object.keys(state.lists)).toEqual(['default']);
  expect(state.lists.default).toEqual([
    {
      expression: 'a.com',
      id: expect.stringMatching(/./),
      listType: 'WHITE',
      storeId: 'default',
    },
  ]);
  expect(state.settings.debugMode).toBe(true);
});

it.each([
  ['Chrome', true, 'private', 'firefox-private'],
  ['Firefox', false, 'firefox-private', 'private'],
])(
  'puts a list for private windows of another browser in the one of %s',
  (_, isChrome, own, other) => {
    world.isChrome = isChrome;
    const { lists } = read({
      lists: {
        [other]: [rule('a.com'), rule('b.com', 'GREY', { storeId: other })],
        [own]: [rule('c.com', 'GREY', { storeId: own }), rule('a.com')],
      },
    });
    expect(Object.keys(lists)).toEqual([own]);
    expect(lists[own]?.map((r) => `${r.expression} ${r.listType}`)).toEqual([
      'a.com WHITE',
      'a.com WHITE',
      'b.com GREY',
      'c.com GREY',
    ]);
  },
);
