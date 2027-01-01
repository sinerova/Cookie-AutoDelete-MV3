import {
  cookieDetails,
  getCookiesOfTab,
  getTabStoreId,
  MARKER_COOKIE,
  prepareCookie,
  removeCookies,
  restoreCookie,
} from '../../src/services/cookies';
import { cookie, fake, tab } from '../helpers';

describe('cookieDetails', () => {
  it('names the first party in Firefox only, which needs it', () => {
    const details: { firstPartyDomain?: string; name: string } = { name: 'a' };
    expect(cookieDetails(details)).toHaveProperty('firstPartyDomain');
    world.isChrome = true;
    expect(cookieDetails({ firstPartyDomain: '', name: 'a' })).toEqual({
      name: 'a',
    });
  });

  it('leaves out an undefined partition key, which browsers reject', () => {
    world.isChrome = true;
    expect(cookieDetails({ partitionKey: undefined })).toEqual({});
    expect(cookieDetails({ partitionKey: {} })).toEqual({ partitionKey: {} });
  });
});

it.each([
  [
    { cookieStoreId: 'firefox-container-1', incognito: false },
    'firefox-container-1',
  ],
  [{ incognito: false }, '0'],
  [{ incognito: true }, '1'],
])('the store of the tab %p is %p', (details, storeId) => {
  expect(getTabStoreId(details)).toBe(storeId);
});

it.each([
  [
    '.sub.google.com',
    '/test',
    false,
    'http://sub.google.com/test',
    'google.com',
  ],
  ['127.0.0.1', '/', true, 'https://127.0.0.1/', '127.0.0.1'],
  ['2001:db8::1', '/', true, 'https://[2001:db8::1]/', '2001:db8::1'],
  ['', '/home/a.html', true, 'file:///home/a.html', 'file:///home/a.html'],
])(
  'prepares a cookie of %p with path %p (secure: %p)',
  (domain, path, secure, url, mainDomain) => {
    const prepared = prepareCookie(cookie('a', domain, { path, secure }));
    expect(prepared).toMatchObject({ mainDomain, preparedCookieDomain: url });
  },
);

describe('getCookiesOfTab', () => {
  const names = async (...args: Parameters<typeof tab>) =>
    (await getCookiesOfTab(tab(...args))).map(({ name }) => name);

  it('finds the cookies of the site, without the marker of old versions', async () => {
    world.cookies = [
      cookie('a', 'example.com'),
      cookie('b', '.sub.example.com'),
      cookie('c', 'other.com'),
      cookie('d', 'example.com', { storeId: 'firefox-container-1' }),
      cookie(MARKER_COOKIE, 'example.com'),
    ];
    expect(await names('https://www.example.com/a')).toEqual(['a', 'b']);
    // Partitioned ones are only found when asked for.
    expect(fake().cookies.getAll).toHaveBeenLastCalledWith(
      expect.objectContaining({ partitionKey: {} }),
    );
  });

  it('finds the cookies of a local directory', async () => {
    world.cookies = [
      cookie('a', '', { path: '/test/page.html' }),
      cookie('b', '', { path: '/other/page.html' }),
      cookie('c', 'example.com', { path: '/test/' }),
    ];
    expect(await names('file:///test/file.html')).toEqual(['a']);
  });

  it('takes no directory for another one that contains its name', async () => {
    world.cookies = ['/tmp/a', '/tmp/a/b', '/tmp/ab', '/var/tmp/a'].map(
      (path) => cookie(path, '', { path }),
    );
    expect(await names('file:///tmp/a/test.html')).toEqual([
      '/tmp/a',
      '/tmp/a/b',
    ]);
  });

  it.each([undefined, 'about:home', 'bad'])('has none for %p', async (url) => {
    world.cookies = [cookie('a', 'example.com')];
    expect(await names(url as string)).toEqual([]);
  });

  it('looks up each first party while Firefox isolates them', async () => {
    const parties: unknown[] = [];
    fake().cookies.getAll.mockImplementation(async (details: object) => {
      if (!('firstPartyDomain' in details)) throw new Error('firstPartyDomain');
      parties.push(details.firstPartyDomain);
      return [cookie(String(details.firstPartyDomain), '10.1.1.1')];
    });
    expect(await names('https://10.1.1.1:8080/')).toEqual(parties);
    expect(parties).toEqual([
      '10.1.1.1',
      '(https,10.1.1.1)',
      '(https,10.1.1.1,8080)',
    ]);
  });
});

it('removeCookies says whether a cookie was there', async () => {
  const partitionKey = { topLevelSite: 'https://shop.com' };
  const a = cookie('a', '.example.com', { partitionKey });
  world.cookies = [a];
  const remove = () => removeCookies([prepareCookie(a)], [a]);
  expect(await remove()).toEqual([{ status: 'fulfilled', value: true }]);
  expect(fake().cookies.remove).toHaveBeenCalledWith({
    firstPartyDomain: undefined,
    name: 'a',
    partitionKey,
    storeId: 'firefox-default',
    url: 'https://example.com/',
  });
  expect(await remove()).toEqual([{ status: 'fulfilled', value: false }]);
});

it('restoreCookie names no domain for cookies of just one host', async () => {
  world.isChrome = true;
  for (const c of [
    cookie('plain', '.example.com', { expirationDate: 2e9 }),
    cookie('hostOnly', 'example.com', { hostOnly: true }),
    cookie('__Host-id', 'example.com'),
    cookie('local', ''),
  ])
    await restoreCookie(prepareCookie(c));
  const { calls } = fake().cookies.set.mock as unknown as {
    calls: [Partial<browser.cookies.Cookie>][];
  };
  expect(calls.map(([c]) => [c.name, c.domain])).toEqual([
    ['plain', '.example.com'],
    ['hostOnly', undefined],
    ['__Host-id', undefined],
  ]);
  expect(calls[0][0]).toMatchObject({
    expirationDate: 2e9,
    url: 'https://example.com/',
    value: 'secret',
  });
});
