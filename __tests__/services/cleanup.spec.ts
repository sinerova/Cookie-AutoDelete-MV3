import { runCleanup } from '../../src/services/cleanup';
import { MARKER_COOKIE } from '../../src/services/cookies';
import {
  getVisitedSites,
  restoreVisitedSites,
} from '../../src/services/visitedSites';
import type { Settings } from '../../src/settings';
import type { CleanupOptions, Expression, Lists } from '../../src/types';
import { cookie, fake, rule, stateWith, tab } from '../helpers';

const NORMAL = { greyCleanup: false, ignoreOpenTabs: false };
const RESTART = { greyCleanup: true, ignoreOpenTabs: false };
const ALL_TYPES: Partial<Settings> = {
  cacheCleanup: true,
  indexedDBCleanup: true,
  localStorageCleanup: true,
  serviceWorkersCleanup: true,
};
const OPTIONS = { Cache: 'cache', IndexedDB: 'indexedDB' };

/** Runs a cleanup. Returns its result and the requests to remove site data. */
const clean = async (
  options: CleanupOptions = NORMAL,
  settings: Partial<Settings> = {},
  lists: Lists = {},
  containerNames = {},
) => {
  fake().browsingData.remove.mockClear();
  const result = await runCleanup(
    stateWith(settings, { containerNames, lists }),
    options,
  );
  const calls = fake().browsingData.remove.mock.calls as unknown as [
    { cookieStoreId?: string; hostnames?: string[]; origins?: string[] },
    object,
  ][];
  return { ...result, requests: calls };
};
const names = () => world.cookies.map(({ name }) => name);
const visit = async (sites: Record<string, string[]>, storeId = '0') => {
  fake().storage.local.data.visitedSites = { [storeId]: sites };
  await restoreVisitedSites();
};

beforeEach(async () => {
  // For the timers of the notifications.
  jest.useFakeTimers();
  world.isChrome = true;
  await visit({});
});

describe('what happens to the cookies and the site data of a site', () => {
  const NONE: string[] = [];
  const ALL = ['Cache', 'IndexedDB', 'LocalStorage', 'ServiceWorkers'];
  const SOME = ['Cache', 'IndexedDB'];
  const sid = { cleanAllCookies: false, cookieNames: ['sid'] };
  const other = { cleanAllCookies: false, cookieNames: ['other'] };
  const some = { cleanSiteData: ['Cache', 'IndexedDB'] } as const;

  // Site data follows its own rule: keeping the cookies does not keep it.
  it.each<[string, Expression | undefined, CleanupOptions, string, string[]]>([
    ['unlisted', undefined, NORMAL, 'reasonCleanNoList', ALL],
    ['unlisted', undefined, RESTART, 'reasonCleanStartupNoList', ALL],
    ['white', rule('a.com'), NORMAL, 'kept', NONE],
    ['white', rule('a.com'), RESTART, 'kept', NONE],
    [
      'white, cleaning some site data',
      rule('a.com', 'WHITE', some),
      NORMAL,
      'kept',
      SOME,
    ],
    [
      'white, cleaning some site data',
      rule('a.com', 'WHITE', some),
      RESTART,
      'kept',
      SOME,
    ],
    [
      'white, keeping this name',
      rule('a.com', 'WHITE', sid),
      NORMAL,
      'kept',
      NONE,
    ],
    [
      'white, keeping another name',
      rule('a.com', 'WHITE', other),
      NORMAL,
      'reasonCleanCookieName',
      NONE,
    ],
    [
      'white, keeping another name',
      rule('a.com', 'WHITE', other),
      RESTART,
      'reasonCleanCookieName',
      NONE,
    ],
    ['grey', rule('a.com', 'GREY'), NORMAL, 'kept', NONE],
    ['grey', rule('a.com', 'GREY'), RESTART, 'reasonCleanGreyList', ALL],
    [
      'grey, cleaning some site data',
      rule('a.com', 'GREY', some),
      NORMAL,
      'kept',
      SOME,
    ],
    [
      'grey, cleaning some site data',
      rule('a.com', 'GREY', some),
      RESTART,
      'reasonCleanGreyList',
      ALL,
    ],
    [
      'grey, keeping this name',
      rule('a.com', 'GREY', sid),
      RESTART,
      'kept',
      NONE,
    ],
    [
      'grey, keeping another name',
      rule('a.com', 'GREY', other),
      NORMAL,
      'reasonCleanCookieName',
      NONE,
    ],
    [
      'grey, keeping another name',
      rule('a.com', 'GREY', other),
      RESTART,
      'reasonCleanGreyList',
      ALL,
    ],
  ])('%s (%#)', async (_, listed, options, reason, types) => {
    world.cookies = [cookie('sid', '.a.com')];
    const lists: Lists = listed ? { default: [listed] } : {};
    const { log } = await clean(options, ALL_TYPES, lists);
    const [cleaned] = log.storeIds['0'] ?? [];
    expect(cleaned?.reason ?? 'kept').toBe(reason);
    expect(names()).toEqual(reason === 'kept' ? ['sid'] : []);
    const cleanedTypes = Object.entries(log.browsingDataCleanup)
      .filter(([, domains]) => domains.length > 0)
      .map(([type]) => type);
    expect(cleanedTypes).toEqual(types);
  });

  it.each([
    [NORMAL, 'reasonCleanCookieExpired'],
    [RESTART, 'reasonCleanCookieExpiredRestart'],
  ])(
    'an expired cookie goes, even from a white site',
    async (options, reason) => {
      const lists = { default: [rule('a.com')] };
      world.cookies = [
        cookie('old', 'a.com', { expirationDate: 1000 }),
        cookie('new', 'a.com', { expirationDate: Date.now() / 1000 + 99 }),
        cookie('session', 'a.com'),
      ];
      await clean(options, {}, lists);
      expect(names()).toEqual(['old', 'new', 'session']);
      const { log } = await clean(
        options,
        { cleanExpiredCookies: true },
        lists,
      );
      expect(names()).toEqual(['new', 'session']);
      expect(log.storeIds['0'][0].reason).toBe(reason);
    },
  );
});

describe('open tabs', () => {
  const PARTITIONED = { partitionKey: { topLevelSite: 'https://shop.com' } };

  it('keep the cookies and the site data of their site', async () => {
    world.cookies = [
      cookie('open', 'sub.a.com'),
      cookie('closed', 'b.com'),
      cookie('container', 'a.com', { storeId: '1' }),
    ];
    world.tabs = [tab('https://www.a.com/page')];
    const { log } = await clean(NORMAL, { cacheCleanup: true });
    expect(names()).toEqual(['open', 'container']);
    expect(log.browsingDataCleanup.Cache).toEqual(['b.com']);
    await clean({ greyCleanup: false, ignoreOpenTabs: true });
    expect(names()).toEqual(['container']);
  });

  it('do not count once they are discarded, if that is set', async () => {
    world.cookies = [cookie('a', 'a.com')];
    world.tabs = [tab('https://a.com', { discarded: true })];
    await clean();
    expect(names()).toEqual(['a']);
    await clean(NORMAL, { discardedCleanup: true });
    expect(names()).toEqual([]);
  });

  it('keep the cookies of sites that are embedded in them', async () => {
    world.cookies = [cookie('a', 'pay.com', PARTITIONED)];
    world.tabs = [tab('https://shop.com')];
    await clean();
    expect(names()).toEqual(['a']);
  });

  // Firefox with first-party isolation, in both of its forms.
  it.each(['shop.com', '(https,shop.com)', '(http,shop.com,8080)'])(
    'keep the cookies of sites that are embedded in them, isolated as %s',
    async (firstPartyDomain) => {
      world.isChrome = false;
      world.cookies = [cookie('a', 'pay.com', { firstPartyDomain })];
      world.tabs = [tab('https://www.shop.com')];
      await clean();
      expect(names()).toEqual(['a']);
      world.tabs = [];
      await clean();
      expect(names()).toEqual([]);
    },
  );

  it.each([
    ['cleaned', {}, []],
    [
      'kept by a rule that cleans site data',
      { default: [rule('pay.com', 'WHITE', { cleanSiteData: ['Cache'] })] },
      ['a'],
    ],
  ])(
    'keep their site data when a cookie from a closed page is %s',
    async (_, lists, left) => {
      world.cookies = [cookie('a', 'pay.com', PARTITIONED)];
      world.tabs = [tab('https://pay.com')];
      const { requests } = await clean(NORMAL, ALL_TYPES, lists);
      expect(names()).toEqual(left);
      expect(requests).toEqual([]);
    },
  );
});

it.each([
  ['Chrome', true],
  ['Firefox', false],
])(
  'cleans the cookie of a subdomain without the one of its kept domain in %s',
  async (_, isChrome) => {
    world.isChrome = isChrome;
    const { storeId } = cookie('', '');
    world.cookies = [
      cookie('sid', '.a.com'),
      cookie('sid', 'sub.a.com', { hostOnly: true }),
      cookie('sid', 'b.com', { hostOnly: true }),
      // A domain that looks like a public suffix, and is none.
      cookie('sid', '.school.de'),
      cookie('sid', 'app.school.de', { hostOnly: true }),
    ];
    const lists = { default: [rule('a.com'), rule('school.de')] };
    const { log } = await clean(NORMAL, {}, lists);
    expect(world.cookies.map(({ domain }) => domain)).toEqual([
      '.a.com',
      '.school.de',
    ]);
    expect(log.storeIds[storeId]?.map((c) => c.cookie.domain)).toEqual([
      'sub.a.com',
      'b.com',
      'app.school.de',
    ]);
  },
);

describe('cookie stores', () => {
  const work = { cookieStoreId: 'firefox-container-1', name: 'Work' };
  const inWork = { storeId: work.cookieStoreId };

  beforeEach(() => {
    world.isChrome = false;
    world.containers = [work];
  });

  it('follow the list of their container while support for containers is on', async () => {
    const lists = {
      default: [rule('a.com')],
      'firefox-container-1': [rule('b.com')],
    };
    world.cookies = [
      cookie('a', 'a.com', inWork),
      cookie('b', 'b.com', inWork),
    ];
    await clean(NORMAL, {}, lists);
    expect(names()).toEqual(['a', 'b']);
    const settings = { contextualIdentities: true };
    const containerNames = { 'firefox-container-1': 'Work' };
    const { log, sites } = await clean(NORMAL, settings, lists, containerNames);
    expect(names()).toEqual(['b']);
    expect(Object.keys(log.storeIds)).toEqual(['firefox-container-1']);
    expect(sites).toEqual(['a.com (Work)']);
  });

  it('are cleaned apart where Firefox can, and all at once otherwise', async () => {
    world.cookies = [
      cookie('a', 'www.a.com'),
      cookie('b', 'www.b.com', inWork),
    ];
    const { requests } = await clean(NORMAL, {
      contextualIdentities: true,
      localStorageCleanup: true,
      serviceWorkersCleanup: true,
    });
    const a = ['www.a.com', '.www.a.com'];
    const b = ['www.b.com', '.www.b.com'];
    expect(requests).toEqual([
      [
        { cookieStoreId: 'firefox-default', hostnames: a },
        { localStorage: true },
      ],
      [
        { ...{ cookieStoreId: 'firefox-container-1' }, hostnames: b },
        { localStorage: true },
      ],
      [{ hostnames: [...a, ...b] }, { serviceWorkers: true }],
    ]);
  });

  it('of private windows are counted, but leave no trace', async () => {
    world.hasIncognitoAccess = true;
    world.cookies = [cookie('a', 'secret.com', { storeId: 'firefox-private' })];
    const { log, requests, sites } = await clean(NORMAL, ALL_TYPES);
    expect(names()).toEqual([]);
    expect(log.recentlyCleaned).toBe(1);
    expect([log.storeIds, sites, requests]).toEqual([{}, [], []]);
  });

  it('do not stop each other when one cannot be read', async () => {
    const { getAll } = fake().cookies;
    const find = getAll.getMockImplementation() as typeof getAll;
    getAll.mockImplementation((details) =>
      details.storeId === 'firefox-default'
        ? Promise.reject(new Error('broken'))
        : find(details),
    );
    world.cookies = [cookie('a', 'a.com', inWork)];
    await clean(NORMAL, { contextualIdentities: true });
    expect(names()).toEqual([]);
    expect(takeErrors()).toEqual([expect.stringContaining('broken')]);
  });
});

describe('the result', () => {
  it('only has the cookies that were really removed, and reports a failure once', async () => {
    world.cookies = ['a', 'b', 'gone', 'd'].map((n) => cookie(n, `${n}.com`));
    const { remove } = fake().cookies;
    remove
      .mockRejectedValueOnce(new Error('first'))
      .mockRejectedValueOnce(new Error('second'))
      .mockResolvedValueOnce(null);
    const { log, sites } = await clean();
    expect(log.recentlyCleaned).toBe(1);
    expect(sites).toEqual(['d.com']);
    expect(takeErrors()).toEqual([
      expect.stringMatching(/2 of 4 cookies[^]*first/),
    ]);
    expect(fake().notifications.create).toHaveBeenCalledTimes(1);
  });

  it('only has the site data that was really removed', async () => {
    world.cookies = [cookie('a', 'a.com')];
    fake().browsingData.remove.mockRejectedValueOnce(new Error('broken'));
    const { log } = await clean(NORMAL, ALL_TYPES);
    expect(log.browsingDataCleanup).toEqual({
      Cache: [],
      IndexedDB: ['a.com'],
      LocalStorage: ['a.com'],
      ServiceWorkers: ['a.com'],
    });
    expect(log.siteDataCleaned).toBe(true);
    expect(takeErrors()).toHaveLength(1);
  });

  it('asks Chrome for the types that it keeps the files of sites in', async () => {
    world.cookies = [cookie('a', 'a.com')];
    const { requests } = await clean(NORMAL, ALL_TYPES);
    expect(requests.map(([, types]) => types)).toEqual([
      { [OPTIONS.Cache]: true, cacheStorage: true },
      { [OPTIONS.IndexedDB]: true, fileSystems: true },
      { localStorage: true },
      { serviceWorkers: true },
    ]);
  });

  it('hides cookie values in the debug log', async () => {
    world.cookies = [cookie('a', 'a.com')];
    await clean(NORMAL, { debugMode: true });
    const logged = JSON.stringify(jest.mocked(console.debug).mock.calls);
    expect(logged).toContain('a.com');
    expect(logged).not.toContain('secret');
  });

  it('never asks to remove site data without naming a site', async () => {
    // The cookie of a local file has no domain.
    world.cookies = [cookie('a', '', { path: '/home/a.html' })];
    const { requests } = await clean(NORMAL, ALL_TYPES);
    expect(names()).toEqual([]);
    expect(requests).toEqual([]);
  });
});

describe('visited sites, which may have no cookies', () => {
  const settings = { cacheCleanup: true, localStorageCleanup: true };
  const origins = () => getVisitedSites().map(({ origin }) => origin);

  it.each([
    [true, '0', 'origins', 'http://localhost:3000'],
    [false, 'firefox-default', 'hostnames', 'localhost:3000'],
  ])(
    'are cleaned on their port, and then forgotten (Chrome: %p)',
    async (isChrome, storeId, list, site) => {
      world.isChrome = isChrome;
      await visit({ 'http://localhost:3000': [] }, storeId);
      const { log, requests } = await clean(NORMAL, settings);
      expect(requests).toHaveLength(2);
      for (const [options] of requests)
        expect(options).toMatchObject({
          [list]: expect.arrayContaining([site]),
        });
      expect(log.browsingDataCleanup.LocalStorage).toEqual(['localhost']);
      expect(origins()).toEqual([]);
    },
  );

  it('stay while they are open', async () => {
    await visit({ 'https://a.com': [] });
    world.tabs = [tab('https://sub.a.com')];
    expect((await clean(NORMAL, settings)).requests).toEqual([]);
    expect(origins()).toEqual(['https://a.com']);
  });

  it('are remembered again when they were cleaned while open', async () => {
    await visit({ 'https://a.com': [] });
    world.tabs = [tab('https://a.com')];
    const options = { greyCleanup: false, ignoreOpenTabs: true };
    expect((await clean(options, settings)).requests).toHaveLength(2);
    expect(origins()).toEqual(['https://a.com']);
  });

  it('are tried again after a failure, but only what failed', async () => {
    await visit({ 'https://a.com': [] });
    fake().browsingData.remove.mockRejectedValueOnce(new Error('broken'));
    await clean(NORMAL, settings);
    expect(takeErrors()).toHaveLength(1);
    const { requests } = await clean(NORMAL, settings);
    expect(requests.map(([, types]) => types)).toEqual([
      { cache: true, cacheStorage: true },
    ]);
    expect(origins()).toEqual([]);
  });

  it('follow their rule, once per visit', async () => {
    const lists = {
      default: [rule('a.com', 'WHITE', { cleanSiteData: ['Cache'] })],
    };
    await visit({ 'https://a.com': [] });
    const first = await clean(NORMAL, settings, lists);
    expect(first.log.browsingDataCleanup).toMatchObject({
      Cache: ['a.com'],
      LocalStorage: [],
    });
    expect((await clean(NORMAL, settings, lists)).requests).toEqual([]);
    // No longer listed: the rest goes too.
    expect((await clean(NORMAL, settings)).requests).toHaveLength(1);
  });

  it('of a grey rule are cleaned at a restart', async () => {
    const lists = { default: [rule('a.com', 'GREY')] };
    await visit({ 'https://a.com': [] });
    expect((await clean(NORMAL, settings, lists)).requests).toEqual([]);
    expect((await clean(RESTART, settings, lists)).requests).toHaveLength(2);
  });

  it('of a private window are never cleaned, whatever was saved', async () => {
    world.hasIncognitoAccess = true;
    await visit({ 'https://a.com': [] }, '1');
    expect((await clean(NORMAL, settings)).requests).toEqual([]);
  });

  it('are forgotten when their container is gone', async () => {
    world.isChrome = false;
    await visit({ 'https://a.com': [] }, 'firefox-container-9');
    const containers = { ...settings, contextualIdentities: true };
    expect((await clean(NORMAL, containers)).requests).toEqual([]);
    expect(origins()).toEqual([]);
  });
});

describe('the marker cookie of versions up to 4.2.1', () => {
  it.each<[Expression, CleanupOptions, boolean]>([
    [rule('a.com'), NORMAL, false],
    [rule('a.com', 'GREY', { cleanSiteData: ['Cache'] }), NORMAL, false],
    // Still stands for site data to clean at the next restart.
    [rule('a.com', 'GREY'), NORMAL, true],
    [rule('a.com', 'GREY'), RESTART, false],
  ])('is removed once it has served (%#)', async (listed, options, isKept) => {
    world.cookies = [cookie(MARKER_COOKIE, 'a.com')];
    const { log, sites } = await clean(options, {}, { default: [listed] });
    expect(names()).toEqual(isKept ? [MARKER_COOKIE] : []);
    // The user never sees it.
    expect([log.recentlyCleaned, log.storeIds, sites]).toEqual([0, {}, []]);
  });
});
