import { cleanSiteOfTab } from '../../src/services/manualCleanup';
import { cookie, fake, stateWith, tab } from '../helpers';

const messages = () =>
  (
    fake().notifications.create.mock.calls as unknown as [
      string,
      { message: string },
    ][]
  ).map(([, { message }]) => message);
const types = () =>
  (fake().browsingData.remove.mock.calls as unknown as [object, object][]).map(
    ([, type]) => Object.keys(type)[0],
  );
const incognito = { cookieStoreId: 'firefox-private', incognito: true };
const site = 'https://example.com/page';

beforeEach(() => {
  jest.useFakeTimers();
  fake().scripting.executeScript.mockResolvedValue([
    { result: [2, 1] },
    { result: [3, 0] },
    {},
  ]);
});

describe('cookies', () => {
  it('removes those of the site and says how many', async () => {
    world.cookies = [cookie('a', 'example.com'), cookie('b', 'other.com')];
    expect(await cleanSiteOfTab(stateWith(), 'Cookies', tab(site))).toBe(true);
    expect(world.cookies.map(({ name }) => name)).toEqual(['b']);
    expect(messages()).toEqual([
      'manualCleanSuccess:cookiesText|example.com\nmanualCleanRemoved:1|1',
    ]);
  });

  it.each([true, false])(
    'leaves one of the same name on a parent domain (Chrome: %p)',
    async (isChrome) => {
      world.isChrome = isChrome;
      world.cookies = [
        cookie('sid', '.example.com'),
        cookie('sid', 'app.example.com', { hostOnly: true }),
      ];
      const page = tab('https://app.example.com');
      expect(await cleanSiteOfTab(stateWith(), 'Cookies', page)).toBe(true);
      expect(world.cookies.map(({ domain }) => domain)).toEqual([
        '.example.com',
      ]);
    },
  );

  it('says so when there are none, or none can be removed', async () => {
    const clean = () => cleanSiteOfTab(stateWith(), 'Cookies', tab(site));
    expect(await clean()).toBe(false);
    world.cookies = [cookie('a', 'example.com')];
    fake().cookies.remove.mockRejectedValueOnce(new Error('broken'));
    expect(await clean()).toBe(false);
    expect(messages()).toEqual([
      'manualCleanNothing:cookiesText|example.com',
      'manualCleanSuccess:cookiesText|example.com\nmanualCleanRemoved:0|1',
    ]);
  });
});

describe('local storage', () => {
  it('clears it inside the page and adds up its frames', async () => {
    expect(await cleanSiteOfTab(stateWith(), 'LocalStorage', tab(site))).toBe(
      true,
    );
    expect(messages()).toEqual([
      [
        'manualCleanSuccess:localStorageText|example.com',
        'removeStorageCount:5|localStorageText',
        'removeStorageCount:1|sessionStorageText',
      ].join('\n'),
    ]);
  });

  it('reports a page that lets no script in', async () => {
    fake().scripting.executeScript.mockRejectedValue(new Error('Not allowed'));
    expect(await cleanSiteOfTab(stateWith(), 'LocalStorage', tab(site))).toBe(
      false,
    );
    expect(messages()).toEqual([
      'Not allowed',
      'manualCleanNothing:localStorageText|example.com',
    ]);
  });
});

describe('site data', () => {
  it('cleans one type in the container of the tab, also on its port', async () => {
    const page = tab('http://localhost:3000/', {
      cookieStoreId: 'firefox-container-1',
    });
    expect(await cleanSiteOfTab(stateWith(), 'IndexedDB', page)).toBe(true);
    expect(fake().browsingData.remove).toHaveBeenCalledWith(
      {
        cookieStoreId: 'firefox-container-1',
        hostnames: expect.arrayContaining(['localhost', 'localhost:3000']),
      },
      { indexedDB: true },
    );
  });

  it('leaves out what the browser cannot reach in a private window', async () => {
    const page = tab(site, incognito);
    await cleanSiteOfTab(stateWith(), 'All', page);
    expect(types()).toEqual(['cache', 'localStorage', 'serviceWorkers']);
    expect(await cleanSiteOfTab(stateWith(), 'IndexedDB', page)).toBe(false);
    expect(messages().at(-1)).toBe('incognitoSiteDataText');
    world.isChrome = true;
    expect(await cleanSiteOfTab(stateWith(), 'Cache', page)).toBe(false);
    expect(types()).toHaveLength(3);
  });
});

describe('all', () => {
  it('cleans everything, and names the site data that was cleaned', async () => {
    world.cookies = [cookie('a', 'example.com')];
    fake().browsingData.remove.mockRejectedValueOnce(new Error('broken'));
    expect(await cleanSiteOfTab(stateWith(), 'All', tab(site))).toBe(true);
    expect(takeErrors()).toHaveLength(1);
    expect(world.cookies).toEqual([]);
    expect(messages()[1]).toMatch(
      /^activityLogSiteDataDomainsText:indexedDBText, localStorageText, serviceWorkersText\|/,
    );
    expect(messages()).toHaveLength(4);
  });
});

it('does nothing on a page that is no site', async () => {
  world.cookies = [cookie('a', 'example.com')];
  for (const what of ['All', 'Cookies', 'Cache'] as const)
    expect(await cleanSiteOfTab(stateWith(), what, tab('about:blank'))).toBe(
      false,
    );
  expect(world.cookies).toHaveLength(1);
  expect(types()).toEqual([]);
});

it('is quiet when its notifications are off', async () => {
  world.cookies = [cookie('a', 'example.com')];
  const state = stateWith({ manualNotifications: false });
  expect(await cleanSiteOfTab(state, 'All', tab(site))).toBe(true);
  expect(messages()).toEqual([]);
});
