/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */
import {
  addExpression,
  addExpressions,
  cookieCleanup,
  validateSettings,
} from '../../src/redux/Actions';
import { initialState } from '../../src/redux/State';
import createStore from '../../src/redux/Store';
import * as BrowserActionService from '../../src/services/BrowserActionService';
import * as CleanupService from '../../src/services/CleanupService';
import * as Libs from '../../src/services/Libs';
import {
  browserName,
  ListType,
  ReasonClean,
  SettingID,
  SiteDataType,
} from '../../src/typings/Enums';

const settingsAfterValidation = (
  changes: { [id: string]: Setting['value'] },
  cache: CacheMap = {},
) => {
  const settings = { ...initialState.settings };
  for (const [name, value] of Object.entries(changes)) {
    settings[name] = { ...settings[name], value };
  }
  const store = createStore({ ...initialState, cache, settings });
  store.dispatch(validateSettings());
  return store.getState().settings;
};

describe('validateSettings', () => {
  it.each([
    [0, 1],
    [-5, 1],
    [9_999_999, 2_147_483],
    [15, 15],
    ['not a number', initialState.settings[SettingID.CLEAN_DELAY].value],
  ])('should keep a clean delay of %p as %p', (delay, expected) => {
    const settings = settingsAfterValidation({
      [SettingID.CLEAN_DELAY]: delay,
    });
    expect(settings[SettingID.CLEAN_DELAY].value).toBe(expected);
  });

  it('should add a missing setting with its default', () => {
    const settings = { ...initialState.settings };
    delete (settings as { [id: string]: Setting })[SettingID.DEBUG_MODE];
    const store = createStore({ ...initialState, settings });
    store.dispatch(validateSettings());
    expect(store.getState().settings[SettingID.DEBUG_MODE]).toEqual(
      initialState.settings[SettingID.DEBUG_MODE],
    );
  });

  it('should add a missing setting when there is also an unknown one', () => {
    const settings: { [name: string]: Setting } = { ...initialState.settings };
    delete settings[SettingID.CLEAN_DELAY];
    const store = createStore({
      ...initialState,
      settings: { ...settings, newer: { name: 'newer', value: true } },
    });
    store.dispatch(validateSettings());
    expect(store.getState().settings[SettingID.CLEAN_DELAY]).toEqual(
      initialState.settings[SettingID.CLEAN_DELAY],
    );
  });

  it.each([
    [SettingID.CLEANUP_CACHE, 'false', false],
    [SettingID.STAT_LOGGING, 0, true],
    [SettingID.NOTIFY_DURATION, '5', 5],
    [SettingID.NOTIFY_DURATION, '', 3],
  ])('should repair %s when it is %p', (name, value, expected) => {
    expect(settingsAfterValidation({ [name]: value })[name].value).toBe(
      expected,
    );
  });

  it('should turn off settings that cannot work in Chrome', () => {
    const settings = settingsAfterValidation(
      {
        [SettingID.CONTEXTUAL_IDENTITIES]: true,
        [SettingID.CONTEXT_MENUS]: true,
      },
      { browserDetect: browserName.Chrome },
    );
    expect(settings[SettingID.CONTEXTUAL_IDENTITIES].value).toBe(false);
    expect(settings[SettingID.CONTEXT_MENUS].value).toBe(true);
  });

  it('should turn off settings that cannot work in Firefox for Android', () => {
    const settings = settingsAfterValidation(
      {
        [SettingID.CONTEXT_MENUS]: true,
        [SettingID.CONTEXTUAL_IDENTITIES]: true,
        [SettingID.CLEANUP_CACHE]: true,
        [SettingID.CLEANUP_INDEXEDDB]: true,
        [SettingID.CLEANUP_LOCALSTORAGE]: true,
        [SettingID.CLEANUP_SERVICEWORKERS]: true,
        [SettingID.NUM_COOKIES_ICON]: true,
      },
      { browserDetect: browserName.Firefox, platformOs: 'android' },
    );
    expect(settings[SettingID.CONTEXT_MENUS].value).toBe(false);
    expect(settings[SettingID.CONTEXTUAL_IDENTITIES].value).toBe(false);
    expect(settings[SettingID.NUM_COOKIES_ICON].value).toBe(false);
    expect(settings[SettingID.CLEANUP_CACHE].value).toBe(false);
    expect(settings[SettingID.CLEANUP_INDEXEDDB].value).toBe(false);
    expect(settings[SettingID.CLEANUP_LOCALSTORAGE].value).toBe(false);
    expect(settings[SettingID.CLEANUP_SERVICEWORKERS].value).toBe(false);
  });
});

describe('cookieCleanup', () => {
  const cookiesOf = (...hostnames: string[]) =>
    hostnames.map(
      (hostname) =>
        ({
          cookie: { hostname },
          reason: ReasonClean.NoMatchedExpression,
        }) as CleanReasonObject,
    );
  const notify = jest
    .spyOn(Libs, 'showNotification')
    .mockImplementation(() => undefined);
  const sleep = jest.spyOn(Libs, 'sleep').mockResolvedValue(undefined);
  afterAll(() => {
    notify.mockRestore();
    sleep.mockRestore();
    global.browser.i18n.getMessage.mockReset();
  });

  const cleanUp = async (
    result: Partial<ActivityLog>,
    settings: { [id: string]: Setting['value'] } = {},
  ) => {
    const cachedResults = {
      browsingDataCleanup: {},
      dateTime: '2026-01-01T00:00:00.000Z',
      recentlyCleaned: 0,
      siteDataCleaned: false,
      storeIds: {},
      ...result,
    };
    jest.spyOn(CleanupService, 'cleanCookiesOperation').mockResolvedValueOnce({
      cachedResults,
      setOfDeletedDomainCookies: Object.values(cachedResults.storeIds)
        .flat()
        .map(({ cookie }) => cookie.hostname),
    });
    global.browser.i18n.getMessage.mockImplementation(
      (key: string, args: string[] = []) => [key, ...args].join('|'),
    );
    const store = createStore({
      ...initialState,
      settings: {
        ...initialState.settings,
        ...Object.fromEntries(
          Object.entries(settings).map(([name, value]) => [
            name,
            { name, value },
          ]),
        ),
      },
    });
    await store.dispatch(
      cookieCleanup({ greyCleanup: false, ignoreOpenTabs: false }),
    );
    return { cachedResults, state: store.getState() };
  };
  const messages = () => notify.mock.calls.map(([{ msg }]) => msg);

  it('should count, log and report the cookies it removed', async () => {
    const { cachedResults, state } = await cleanUp({
      recentlyCleaned: 2,
      storeIds: { default: cookiesOf('a.com', 'b.com') },
    });
    expect(state.cookieDeletedCounterTotal).toBe(2);
    expect(state.cookieDeletedCounterSession).toBe(2);
    expect(state.activityLog).toEqual([cachedResults]);
    expect(messages()).toEqual(['notificationContent|2|2|a.com, b.com ...']);
  });

  it('should log and report site data that was cleaned without cookies', async () => {
    const { cachedResults, state } = await cleanUp({
      browsingDataCleanup: { Cache: ['a.com'], IndexedDB: ['a.com', 'b.com'] },
      siteDataCleaned: true,
    });
    expect(state.cookieDeletedCounterTotal).toBe(0);
    expect(state.activityLog).toEqual([cachedResults]);
    expect(messages()).toEqual([
      'activityLogSiteDataDomainsText|siteDataText|a.com, b.com',
    ]);
  });

  it('should stay quiet when nothing was cleaned', async () => {
    const { state } = await cleanUp({});
    expect(state.activityLog).toEqual([]);
    expect(messages()).toEqual([]);
  });

  it('should follow the settings for the log and the notifications', async () => {
    const { state } = await cleanUp(
      { recentlyCleaned: 1, storeIds: { default: cookiesOf('a.com') } },
      { [SettingID.NOTIFY_AUTO]: false, [SettingID.STAT_LOGGING]: false },
    );
    expect(state.cookieDeletedCounterTotal).toBe(0);
    expect(state.activityLog).toEqual([]);
    expect(messages()).toEqual([]);
  });
});

describe('addExpressions', () => {
  // Firefox with containers: firefox-default is stored as default, and a
  // container without its own defaults uses those of the default list.
  const state: State = {
    ...initialState,
    cache: { browserDetect: browserName.Firefox },
    lists: {
      default: [
        {
          cleanAllCookies: true,
          cleanSiteData: [SiteDataType.INDEXEDDB],
          expression: '_Default:GREY',
          id: 'grey-default',
          listType: ListType.GREY,
          storeId: 'default',
        },
      ],
    },
    settings: {
      ...initialState.settings,
      [SettingID.CONTEXTUAL_IDENTITIES]: {
        name: SettingID.CONTEXTUAL_IDENTITIES,
        value: true,
      },
    },
  };
  const white = ListType.WHITE;
  const grey = ListType.GREY;
  const payloads: Expression[] = [
    {
      cleanAllCookies: false,
      cleanSiteData: [SiteDataType.CACHE],
      expression: '_Default:WHITE',
      listType: white,
      storeId: 'firefox-default',
    },
    // Uses the _Default:WHITE added just before it.
    { expression: 'a.com', listType: white, storeId: 'firefox-default' },
    // Uses the stored _Default:GREY, not the one later in this batch.
    { expression: 'b.com', listType: grey, storeId: 'default' },
    {
      cleanAllCookies: false,
      expression: '_Default:GREY',
      listType: grey,
      storeId: 'default',
    },
    // A container falls back to the defaults of the default list.
    { expression: 'c.com', listType: white, storeId: 'firefox-container-1' },
    // Already added above.
    { expression: 'a.com', listType: grey, storeId: 'default' },
  ];
  const withoutIds = (l: StoreIdToExpressionList) =>
    Object.fromEntries(
      Object.entries(l).map(([k, v]) => [k, v.map((e) => ({ ...e, id: '' }))]),
    );

  it('should store the same lists as one addExpression per payload', () => {
    const batched = createStore(state);
    batched.dispatch(addExpressions(payloads));
    const oneByOne = createStore(state);
    payloads.forEach((p) => oneByOne.dispatch(addExpression(p)));
    const { lists } = batched.getState();
    expect(withoutIds(lists)).toEqual(withoutIds(oneByOne.getState().lists));
    const find = (storeId: string, expression: string) =>
      lists[storeId].find((e) => e.expression === expression);
    expect(find('default', 'a.com')).toMatchObject({
      cleanAllCookies: false,
      cleanSiteData: [SiteDataType.CACHE],
      listType: white,
    });
    expect(find('default', 'b.com')).toMatchObject({
      cleanAllCookies: true,
      cleanSiteData: [SiteDataType.INDEXEDDB],
    });
    expect(find('default', '_Default:GREY')?.id).toBe('grey-default');
    expect(find('firefox-container-1', 'c.com')).toMatchObject({
      cleanAllCookies: false,
      cleanSiteData: [SiteDataType.CACHE],
    });
    expect(lists['firefox-default']).toBeUndefined();
  });

  it('should update the icons once for the whole batch', () => {
    const spy = jest
      .spyOn(BrowserActionService, 'checkIfProtected')
      .mockResolvedValue();
    const store = createStore(state);
    const listener = jest.fn();
    store.subscribe(listener);
    store.dispatch(addExpressions(payloads));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(store.getState());
    spy.mockRestore();
  });

  it('should resolve container defaults at most once per storeId and listType', () => {
    const spy = jest.spyOn(Libs, 'getContainerExpressionDefault');
    const batch: Expression[] = [
      { expression: 'a.com', listType: white, storeId: 'default' },
      { expression: 'b.com', listType: white, storeId: 'firefox-default' },
      { expression: 'c.com', listType: white, storeId: 'default' },
      { expression: 'd.com', listType: grey, storeId: 'default' },
      { expression: 'e.com', listType: grey, storeId: 'firefox-default' },
      { expression: 'f.com', listType: white, storeId: 'firefox-container-1' },
      { expression: 'g.com', listType: white, storeId: 'firefox-container-1' },
    ];
    const store = createStore(state);
    store.dispatch(addExpressions(batch));

    // Only three unique sanitized (storeId, listType) pairs exist in the batch.
    expect(spy).toHaveBeenCalledTimes(3);
    expect(spy).toHaveBeenCalledWith(expect.anything(), 'default', white);
    expect(spy).toHaveBeenCalledWith(expect.anything(), 'default', grey);
    expect(spy).toHaveBeenCalledWith(
      expect.anything(),
      'firefox-container-1',
      white,
    );
    spy.mockRestore();
  });

  it('should propagate default-store _Default:<listType> to containers without own defaults during a batch', () => {
    const baseState: State = {
      ...state,
      lists: {
        'firefox-container-2': [
          {
            cleanAllCookies: true,
            cleanSiteData: [SiteDataType.LOCALSTORAGE],
            expression: '_Default:WHITE',
            id: 'c2-white-default',
            listType: white,
            storeId: 'firefox-container-2',
          },
        ],
      },
    };
    const batch: Expression[] = [
      // Primes the cache for container-1 with the empty CAD fallback.
      {
        expression: 'before-default.com',
        listType: white,
        storeId: 'firefox-container-1',
      },
      // Primes the cache for container-2 with its own stored default.
      {
        expression: 'c2-before.com',
        listType: white,
        storeId: 'firefox-container-2',
      },
      // First _Default:WHITE for default sets the fallback for containers without one.
      {
        cleanAllCookies: false,
        cleanSiteData: [SiteDataType.CACHE],
        expression: '_Default:WHITE',
        listType: white,
        storeId: 'firefox-default',
      },
      // Duplicate _Default:WHITE for default must be ignored.
      {
        cleanAllCookies: true,
        cleanSiteData: [SiteDataType.SERVICEWORKERS],
        expression: '_Default:WHITE',
        listType: white,
        storeId: 'default',
      },
      // Previously cached container-1 now inherits default's _Default:WHITE.
      {
        expression: 'after-default.com',
        listType: white,
        storeId: 'firefox-container-1',
      },
      // Container-2 keeps its own stored default.
      {
        expression: 'c2-after.com',
        listType: white,
        storeId: 'firefox-container-2',
      },
      // Unseen container-3 also inherits default's _Default:WHITE.
      {
        expression: 'c3-after.com',
        listType: white,
        storeId: 'firefox-container-3',
      },
      // Container-1 adds its own _Default:WHITE (inheriting cleanAllCookies from default).
      {
        cleanSiteData: [SiteDataType.INDEXEDDB],
        expression: '_Default:WHITE',
        listType: white,
        storeId: 'firefox-container-1',
      },
      // Duplicate _Default:WHITE for container-1 must be ignored.
      {
        cleanAllCookies: true,
        cleanSiteData: [SiteDataType.SERVICEWORKERS],
        expression: '_Default:WHITE',
        listType: white,
        storeId: 'firefox-container-1',
      },
      // Subsequent container-1 expressions use container-1's own default.
      {
        expression: 'after-c1-default.com',
        listType: white,
        storeId: 'firefox-container-1',
      },
      // GREY in container-1 is unaffected by default's _Default:WHITE.
      {
        expression: 'c1-grey.com',
        listType: grey,
        storeId: 'firefox-container-1',
      },
    ];

    const batched = createStore(baseState);
    batched.dispatch(addExpressions(batch));
    const oneByOne = createStore(baseState);
    batch.forEach((p) => oneByOne.dispatch(addExpression(p)));

    const { lists } = batched.getState();
    expect(withoutIds(lists)).toEqual(withoutIds(oneByOne.getState().lists));

    const find = (storeId: string, expression: string) =>
      lists[storeId].find((e) => e.expression === expression);
    expect(find('firefox-container-1', 'before-default.com')).toMatchObject({
      cleanAllCookies: undefined,
      cleanSiteData: [],
    });
    expect(find('firefox-container-1', 'after-default.com')).toMatchObject({
      cleanAllCookies: false,
      cleanSiteData: [SiteDataType.CACHE],
    });
    expect(find('firefox-container-2', 'c2-after.com')).toMatchObject({
      cleanAllCookies: true,
      cleanSiteData: [SiteDataType.LOCALSTORAGE],
    });
    expect(find('firefox-container-3', 'c3-after.com')).toMatchObject({
      cleanAllCookies: false,
      cleanSiteData: [SiteDataType.CACHE],
    });
    expect(find('firefox-container-1', 'after-c1-default.com')).toMatchObject({
      cleanAllCookies: false,
      cleanSiteData: [SiteDataType.INDEXEDDB],
    });
    expect(find('firefox-container-1', 'c1-grey.com')).toMatchObject({
      cleanAllCookies: undefined,
      cleanSiteData: [],
    });
  });

  it('should not propagate default-store defaults to non-default stores when contextual identities are disabled', () => {
    const noContainersState: State = {
      ...state,
      lists: {},
      settings: {
        ...state.settings,
        [SettingID.CONTEXTUAL_IDENTITIES]: {
          name: SettingID.CONTEXTUAL_IDENTITIES,
          value: false,
        },
      },
    };
    const batch: Expression[] = [
      {
        expression: 'private-before.com',
        listType: white,
        storeId: 'firefox-private',
      },
      {
        cleanAllCookies: false,
        cleanSiteData: [SiteDataType.CACHE],
        expression: '_Default:WHITE',
        listType: white,
        storeId: 'default',
      },
      {
        expression: 'private-after.com',
        listType: white,
        storeId: 'firefox-private',
      },
    ];

    const batched = createStore(noContainersState);
    batched.dispatch(addExpressions(batch));
    const oneByOne = createStore(noContainersState);
    batch.forEach((p) => oneByOne.dispatch(addExpression(p)));

    const { lists } = batched.getState();
    expect(withoutIds(lists)).toEqual(withoutIds(oneByOne.getState().lists));
    expect(
      lists['firefox-private'].find(
        (e) => e.expression === 'private-after.com',
      ),
    ).toMatchObject({
      cleanAllCookies: undefined,
      cleanSiteData: [],
    });
  });
});
