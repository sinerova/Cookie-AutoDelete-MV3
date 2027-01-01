/**
 * A small browser in memory: cookies, storage, tabs and events work, so the tests can
 * look at what happened instead of at which function was called. Every function is a
 * Jest mock, to make one fail or to see its calls. Each test gets a new one.
 */
type Cookie = browser.cookies.Cookie;
type Listener = (...args: any[]) => unknown;

export const createEvent = () => {
  const listeners: Listener[] = [];
  return {
    addListener: jest.fn((...[listener]: [Listener, filter?: unknown]) => {
      listeners.push(listener);
    }),
    emit: (...args: unknown[]) => listeners.forEach((l) => l(...args)),
    removeListener: jest.fn((listener: Listener) => {
      listeners.splice(listeners.indexOf(listener), 1);
    }),
  };
};

const createStorage = () => {
  const data: Record<string, unknown> = {};
  return {
    clear: jest.fn(async () =>
      Object.keys(data).forEach((k) => delete data[k]),
    ),
    data,
    get: jest.fn(async (keys: string | string[]) =>
      Object.fromEntries(
        [keys].flat().flatMap((k) => (k in data ? [[k, data[k]]] : [])),
      ),
    ),
    remove: jest.fn(async (key: string) => void delete data[key]),
    // A copy, as in a real storage area.
    set: jest.fn(async (items: object) => {
      Object.assign(data, JSON.parse(JSON.stringify(items)));
    }),
  };
};

/** What can be different in a test. */
export const createWorld = () => ({
  containers: [] as { cookieStoreId: string; name: string }[],
  cookies: [] as Cookie[],
  hasIncognitoAccess: false,
  isChrome: false,
  os: 'linux',
  tabs: [] as browser.tabs.Tab[],
});
export type World = ReturnType<typeof createWorld>;

const withoutDot = (domain: string) => domain.replace(/^\./, '');

/** Like a browser, which finds the cookies of a domain and its subdomains. */
const isOfDomain = (cookie: Cookie, domain: string) =>
  withoutDot(cookie.domain) === domain ||
  withoutDot(cookie.domain).endsWith(`.${domain}`);

const createCookies = (world: World) => ({
  getAll: jest.fn(
    async (details: { domain?: string; storeId?: string }): Promise<Cookie[]> =>
      world.cookies.filter(
        (c) =>
          (details.storeId === undefined || c.storeId === details.storeId) &&
          (details.domain === undefined || isOfDomain(c, details.domain)),
      ),
  ),
  getAllCookieStores: jest.fn(async () => {
    const regular = world.isChrome ? '0' : 'firefox-default';
    const ids = world.containers.map((c) => c.cookieStoreId);
    return [regular, ...ids].map((id) => ({ id }));
  }),
  onChanged: createEvent(),
  remove: jest.fn(
    async (details: {
      name: string;
      partitionKey?: browser.cookies.PartitionKey;
      storeId: string;
      url: string;
    }) => {
      const found = world.cookies.find(
        (c) =>
          c.name === details.name &&
          c.storeId === details.storeId &&
          c.partitionKey?.topLevelSite === details.partitionKey?.topLevelSite &&
          (c.domain === '' ||
            withoutDot(c.domain) ===
              new URL(details.url).hostname.replace(/^\[(.*)\]$/, '$1')),
      );
      if (!found) return null;
      world.cookies = world.cookies.filter((c) => c !== found);
      return details;
    },
  ),
  set: jest.fn(async (cookie: object) => cookie),
});

export const createBrowser = (world: World) => ({
  action: {
    getTitle: jest.fn(async () => ''),
    setBadgeBackgroundColor: jest.fn(async () => undefined),
    setBadgeText: jest.fn(async () => undefined),
    setBadgeTextColor: jest.fn(async () => undefined),
    setIcon: jest.fn(async (_details: object, callback?: () => void) =>
      callback?.(),
    ),
    setTitle: jest.fn(async () => undefined),
  },
  alarms: {
    clear: jest.fn(async () => true),
    create: jest.fn(async () => undefined),
    onAlarm: createEvent(),
  },
  browsingData: { remove: jest.fn(async () => undefined) },
  contextMenus: {
    create: jest.fn(),
    onClicked: createEvent(),
    removeAll: jest.fn(async () => undefined),
  },
  contextualIdentities: {
    onCreated: createEvent(),
    onRemoved: createEvent(),
    onUpdated: createEvent(),
    query: jest.fn(async () => world.containers),
  },
  cookies: createCookies(world),
  extension: {
    isAllowedIncognitoAccess: jest.fn(async () => world.hasIncognitoAccess),
  },
  i18n: {
    // "key" or "key:first|second".
    getMessage: jest.fn((key: string, args: string[]) =>
      args.length > 0 ? `${key}:${args.join('|')}` : key,
    ),
  },
  notifications: {
    clear: jest.fn(async () => true),
    create: jest.fn(async () => 'id'),
  },
  permissions: {
    contains: jest.fn(async () => true),
    request: jest.fn(async () => true),
  },
  runtime: {
    connect: jest.fn(),
    getBrowserInfo: jest.fn(async () => ({
      buildID: '20250101',
      name: 'Firefox',
      version: '140.0',
    })),
    getManifest: jest.fn(() => ({ name: 'Cookie AutoDelete', version: '4.9' })),
    getPlatformInfo: jest.fn(async () => ({ arch: 'x86-64', os: world.os })),
    getURL: jest.fn(
      (path: string) =>
        `${world.isChrome ? 'chrome' : 'moz'}-extension://id/${path}`,
    ),
    id: 'cad@example',
    lastError: undefined as { message: string } | undefined,
    onConnect: createEvent(),
    onInstalled: createEvent(),
    onStartup: createEvent(),
    openOptionsPage: jest.fn(async () => undefined),
    reload: jest.fn(),
  },
  scripting: {
    executeScript: jest.fn(
      async (): Promise<{ result?: [number, number] }[]> => [],
    ),
  },
  storage: { local: createStorage(), session: createStorage() },
  tabs: {
    create: jest.fn(async () => undefined),
    get: jest.fn(async (id: number) => {
      const tab = world.tabs.find((t) => t.id === id);
      if (!tab) throw new Error(`No tab with id: ${id}.`);
      return tab;
    }),
    onRemoved: createEvent(),
    onUpdated: createEvent(),
    query: jest.fn(async ({ active }: { active?: boolean }) =>
      world.tabs.filter((tab) => active === undefined || tab.active === active),
    ),
  },
});
