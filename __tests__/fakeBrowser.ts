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
      const index = listeners.indexOf(listener);
      if (index >= 0) listeners.splice(index, 1);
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

/** A cookie domain without its dot, and without the brackets of Chrome around IPv6. */
const toHost = (domain: string) => domain.replace(/^\.|^\[|\]$/g, '');

/** Like a browser, which finds the cookies of a domain and its subdomains. */
const isOfDomain = (cookie: Cookie, domain: string) =>
  toHost(cookie.domain) === domain ||
  toHost(cookie.domain).endsWith(`.${domain}`);

/** Rejects what the real cookies APIs reject. */
const checkDetails = (world: World, details: object) => {
  if (world.isChrome && 'firstPartyDomain' in details)
    throw new Error("Unexpected property: 'firstPartyDomain'.");
  if ('partitionKey' in details && details.partitionKey === undefined)
    throw new Error('Invalid partitionKey.');
};

interface CookieQuery {
  domain?: string;
  partitionKey?: browser.cookies.PartitionKey;
  storeId?: string;
}

interface RemovalOptions {
  cookieStoreId?: string;
  hostnames?: string[];
  origins?: string[];
  since?: number;
}

/** Rejects what the real browsingData APIs reject. */
const checkRemoval = (
  { isChrome }: World,
  { cookieStoreId, hostnames, origins, since }: RemovalOptions,
  types: object,
) => {
  const names = Object.keys(types);
  const hasAny = (...some: string[]) => names.some((n) => some.includes(n));
  if (isChrome ? hostnames : origins) throw new Error('Unexpected property');
  if (!isChrome && hasAny('cacheStorage', 'fileSystems'))
    throw new Error('Unexpected data type');
  if (cookieStoreId && (isChrome || hasAny('cache', 'serviceWorkers')))
    throw new Error('Unexpected cookieStoreId');
  // That is for the data of every site, which only a new setting may ask for.
  const sites = hostnames ?? origins;
  if (sites ? sites.length === 0 : since !== 0) throw new Error('No sites');
};

const createCookies = (world: World) => ({
  getAll: jest.fn(async (details: CookieQuery): Promise<Cookie[]> => {
    checkDetails(world, details);
    return world.cookies.filter(
      (c) =>
        // Partitioned ones are only found when asked for.
        (details.partitionKey !== undefined || c.partitionKey === undefined) &&
        (details.storeId === undefined || c.storeId === details.storeId) &&
        (details.domain === undefined || isOfDomain(c, details.domain)),
    );
  }),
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
      checkDetails(world, details);
      const host = toHost(new URL(details.url).hostname);
      const found = world.cookies.filter(
        (c) =>
          c.name === details.name &&
          c.storeId === details.storeId &&
          c.partitionKey?.topLevelSite === details.partitionKey?.topLevelSite &&
          (c.domain === '' ||
            toHost(c.domain) === host ||
            (c.domain.startsWith('.') && host.endsWith(c.domain))),
      );
      if (found.length === 0) return null;
      // Chrome removes them all, and Firefox the oldest.
      const gone = world.isChrome ? found : found.slice(0, 1);
      world.cookies = world.cookies.filter((c) => !gone.includes(c));
      return details;
    },
  ),
  set: jest.fn(async (cookie: Partial<Cookie> & { url: string }) => {
    checkDetails(world, cookie);
    const domain = cookie.domain ?? new URL(cookie.url).hostname;
    const isExpired = (cookie.expirationDate ?? Infinity) < Date.now() / 1000;
    if (isExpired)
      world.cookies = world.cookies.filter(
        (c) =>
          c.name !== cookie.name ||
          c.domain !== domain ||
          c.storeId !== cookie.storeId,
      );
    return cookie;
  }),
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
  browsingData: {
    remove: jest.fn(async (options: RemovalOptions, types: object) =>
      checkRemoval(world, options, types),
    ),
  },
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
