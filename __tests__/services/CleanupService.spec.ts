/**
 * Copyright (c) 2022 CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import { advanceTo, clear } from '../dateMock';
import { when } from 'jest-when';
import { initialState } from '../../src/redux/State';
import {
  cleanCookies,
  cleanCookiesOperation,
  cleanSiteData,
  clearCookiesForThisDomain,
  clearLocalStorageForThisDomain,
  clearSiteDataForThisDomain,
  filterSiteData,
  isSafeToClean,
  otherBrowsingDataCleanup,
  prepareCookie,
  removeSiteData,
  returnContainersOfOpenTabDomains,
} from '../../src/services/CleanupService';

jest.requireActual('../../src/services/Libs');
import * as Lib from '../../src/services/Libs';

// This dynamically generates the spies for all functions in Libs
const spyLib: JestSpyObject = global.generateSpies(Lib);

jest.requireActual('../../src/services/CleanupService');
import * as CleanupService from '../../src/services/CleanupService';
import { CADCOOKIENAME } from '../../src/services/Libs';
import {
  getVisitedSites,
  restoreVisitedSites,
} from '../../src/services/VisitedSites';
import {
  ListType,
  OpenTabStatus,
  ReasonClean,
  ReasonKeep,
  SettingID,
  SiteDataType,
  browserName,
} from '../../src/typings/Enums';
const spyCleanupService: JestSpyObject = global.generateSpies(CleanupService);

const sampleTab: browser.tabs.Tab = {
  active: true,
  cookieStoreId: 'firefox-default',
  hidden: false,
  highlighted: false,
  incognito: false,
  index: 0,
  isArticle: false,
  isInReaderMode: false,
  lastAccessed: 12345678,
  pinned: false,
  url: 'https://example.com',
  windowId: 1,
};

const wildCardGreyListGoogle: Expression = {
  expression: '*.google.com',
  id: '1',
  listType: ListType.GREY,
  storeId: 'default',
};

const whiteListYoutube: Expression = {
  expression: 'youtube.com',
  cleanSiteData: [SiteDataType.CACHE],
  id: '2',
  listType: ListType.WHITE,
  storeId: 'default',
};

const wildCardGreyFacebook: Expression = {
  expression: '*.facebook.com',
  id: '3',
  listType: ListType.GREY,
  storeId: 'firefox-container-1',
};

const wildCardGreyGit: Expression = {
  expression: 'git*b.com',
  id: '4',
  listType: ListType.GREY,
  storeId: 'default',
};

const whiteListAllExceptTwitter: Expression = {
  expression: '/^((?!twitter[.]com).)+$/',
  id: '5',
  listType: ListType.WHITE,
  storeId: 'default',
};

const greyMessenger: Expression = {
  expression: 'messenger.com',
  cleanSiteData: [SiteDataType.CACHE],
  id: '6',
  listType: ListType.GREY,
  storeId: 'firefox-container-1',
};

const exampleWithCookieName: Expression = {
  cleanAllCookies: false,
  cookieNames: ['in-cookie-names'],
  expression: 'examplewithcookiename.com',
  id: '7',
  listType: ListType.WHITE,
  storeId: 'default',
};

const exampleWithCookieNameCleanAllCookiesTrue: Expression = {
  ...exampleWithCookieName,
  cleanAllCookies: true,
  expression: 'example-with-cookie-name-clean-all-cookies-true.com',
  id: '8',
};

const exampleWithCookieNameGrey: Expression = {
  ...exampleWithCookieName,
  id: '9',
  listType: ListType.GREY,
  storeId: 'firefox-container-1',
};

const restartListCleanTest: Expression = {
  expression: 'restart.clean',
  id: '10',
  listType: ListType.GREY,
  storeId: 'default',
  cleanSiteData: [SiteDataType.INDEXEDDB],
};

const restartListCleanTestAll: Expression = {
  expression: 'restart.clean.all',
  id: '11',
  listType: ListType.GREY,
  storeId: 'default',
};

const restartListCleanTestAll2: Expression = {
  expression: 'another.restart.clean.all',
  id: '12',
  listType: ListType.GREY,
  storeId: 'default',
  cleanSiteData: [],
};

const sampleState: State = {
  ...initialState,
  lists: {
    default: [
      wildCardGreyGit,
      wildCardGreyListGoogle,
      whiteListYoutube,
      exampleWithCookieName,
      exampleWithCookieNameCleanAllCookiesTrue,
      restartListCleanTest,
      restartListCleanTestAll,
      restartListCleanTestAll2,
    ],
    'firefox-container-1': [
      wildCardGreyFacebook,
      greyMessenger,
      exampleWithCookieNameGrey,
    ],
  },
};

const mockCookie: CookiePropertiesCleanup = {
  domain: 'test.com',
  hostOnly: true,
  hostname: 'test.com',
  httpOnly: true,
  mainDomain: 'test.com',
  name: 'key',
  path: '/',
  preparedCookieDomain: 'https://test.com/',
  sameSite: 'no_restriction',
  secure: true,
  session: true,
  storeId: 'firefox-default',
  value: 'value',
};

const fileCookie: CookiePropertiesCleanup = {
  ...mockCookie,
  domain: '',
  hostname: 'file:///test/test.html',
  mainDomain: 'file:///test/test.html',
  path: 'file:///test/',
  preparedCookieDomain: 'file:///test/test.html',
};

const googleCookie: CookiePropertiesCleanup = {
  ...mockCookie,
  domain: 'google.com',
  name: 'NID',
  path: '/',
  secure: true,
};

const youtubeCookie: CookiePropertiesCleanup = {
  ...mockCookie,
  domain: 'youtube.com',
  name: 'SID',
  path: '/',
  secure: true,
};
const yahooCookie: CookiePropertiesCleanup = {
  ...mockCookie,
  domain: 'yahoo.com',
  name: 'BID',
  path: '/login',
  secure: false,
};

const openTabCookie: CookiePropertiesCleanup = {
  ...mockCookie,
  domain: 'sub.domain.com',
  name: 'openTab',
};

const githubCookie: CookiePropertiesCleanup = {
  ...mockCookie,
  domain: 'github.com',
  name: 'greylist',
};

const personalGoogleCookie: CookiePropertiesCleanup = {
  ...mockCookie,
  domain: 'google.com',
  name: 'NID',
  path: '/',
  secure: true,
  storeId: 'firefox-container-1',
};

const restartCleanCookie: CookiePropertiesCleanup = {
  ...mockCookie,
  domain: 'restart.clean',
  name: 'cleanOnRestart',
};

describe('CleanupService', () => {
  beforeEach(() => {
    // For First Party Isolations not enabled
    when(global.browser.cookies.getAll)
      .calledWith({ domain: 'cad.invalid' })
      .mockResolvedValue([] as never);
    when(global.browser.runtime.getManifest)
      .calledWith()
      .mockReturnValue({ version: '0.12.34' });
    when(global.browser.notifications.create)
      .calledWith(expect.any(String), expect.any(Object))
      .mockResolvedValue('testID' as never);
    when(global.browser.notifications.clear)
      .calledWith(expect.any(String))
      .mockResolvedValue(true as never);
    // Tests only count error notifications, and a real one leaves a clearing
    // timer running after the test.
    spyLib.throwErrorNotification.mockImplementation(() => undefined);
  });
  afterEach(() => {
    clear();
  });
  describe('cleanCookies()', () => {
    const cookies = [
      googleCookie,
      personalGoogleCookie,
      openTabCookie,
      yahooCookie,
      youtubeCookie,
    ];

    const removeCookies: CleanReasonObject[] = cookies.map((cookie) => {
      return {
        cleanCookie: true,
        cookie,
        reason: ReasonClean.NoMatchedExpression,
      } as CleanReasonObject;
    });

    beforeAll(() => {
      when(global.browser.i18n.getMessage)
        .calledWith(expect.any(String))
        .mockReturnValue('');
      when(global.browser.i18n.getMessage)
        .calledWith(expect.any(String), expect.any(Array))
        .mockReturnValue('');
    });

    it('should be called 5 times for cookies.remove', async () => {
      await cleanCookies(initialState, removeCookies);
      expect(global.browser.cookies.remove).toHaveBeenCalledTimes(5);
    });

    it('should return only the cookies that were removed and report a failure once', async () => {
      when(global.browser.cookies.remove)
        .calledWith(expect.any(Object))
        .mockResolvedValueOnce(true as never)
        .mockRejectedValueOnce(new Error('test') as never)
        .mockRejectedValueOnce(new Error('test 2') as never);
      const removed = await cleanCookies(initialState, removeCookies);
      expect(removed).toEqual(
        removeCookies.filter((_, i) => i !== 1 && i !== 2),
      );
      expect(spyLib.throwErrorNotification).toHaveBeenCalledTimes(1);
      expect(global.console.error).toHaveBeenCalledWith(
        expect.stringMatching(/2 of 5 cookies[^]*Error: test/),
      );
    });
    it('should forward partitionKey when removing partitioned cookies', async () => {
      const partitionedCookie: CookiePropertiesCleanup = {
        ...googleCookie,
        partitionKey: { topLevelSite: 'https://example.com' },
      };
      await cleanCookies(initialState, [
        {
          cleanCookie: true,
          cookie: partitionedCookie,
          openTabStatus: OpenTabStatus.TabsWasNotIgnored,
          reason: ReasonClean.NoMatchedExpression,
        },
      ]);
      expect(global.browser.cookies.remove).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'NID',
          partitionKey: { topLevelSite: 'https://example.com' },
        }),
      );
    });
  });

  describe('cleanCookiesOperation()', () => {
    const cleanupProperties: CleanupProperties = {
      greyCleanup: false,
      ignoreOpenTabs: false,
    };
    beforeEach(() => {
      when(global.browser.tabs.query)
        .calledWith(expect.any(Object))
        .mockResolvedValue([
          {
            cookieStoreId: 'firefox-default',
            url: 'https://google.com/search',
          },
          {
            cookieStoreId: 'firefox-default',
            url: 'http://facebook.com/search',
          },
          {
            cookieStoreId: 'firefox-default',
            url: 'http://sub.domain.com',
          },
          {
            cookieStoreId: 'firefox-default',
            url: 'moz-extension://test/settings/settings.html',
          },
        ] as never);
      advanceTo(new Date('2020-06-01 12:34:56'));
    });
    afterEach(() => {
      when(global.browser.extension.isAllowedIncognitoAccess)
        .calledWith()
        .mockResolvedValue(false as never);
      when(global.browser.cookies.getAll)
        .calledWith(expect.any(Object))
        .mockResolvedValue([] as never);
      when(global.browser.cookies.remove)
        .calledWith(expect.any(Object))
        .mockResolvedValue({} as never);
    });

    it('should not clean anything if browserDetect value is missing or is not Firefox or Chrome', async () => {
      const spyBrowserDetect = jest.spyOn(Lib, 'detectBrowser');
      await cleanCookiesOperation(sampleState, cleanupProperties);
      expect(spyBrowserDetect).toHaveBeenCalledTimes(1);
      expect(global.browser.cookies.remove).not.toHaveBeenCalled();
    });

    describe('of visited sites, which have no cookies', () => {
      const cleaned: unknown[] = [];
      const visit = async (origin: string, storeId = '0') => {
        global.browser.storage.local.get.mockResolvedValue({
          visitedSites: { [storeId]: { [origin]: [] } },
        });
        await restoreVisitedSites();
      };
      const cleanUp = async (
        lists: StoreIdToExpressionList = {},
        browserDetect = browserName.Chrome,
        properties = cleanupProperties,
      ) => {
        cleaned.length = 0;
        const { cachedResults } = await cleanCookiesOperation(
          {
            ...initialState,
            cache: { browserDetect, platformOs: 'linux' },
            lists,
            settings: {
              ...initialState.settings,
              ...Object.fromEntries(
                [
                  SettingID.CLEANUP_CACHE,
                  SettingID.CLEANUP_LOCALSTORAGE,
                  ...(browserDetect === browserName.Firefox
                    ? [SettingID.CONTEXTUAL_IDENTITIES]
                    : []),
                ].map((name) => [name, { name, value: true }]),
              ),
            },
          },
          properties,
        );
        return cachedResults.browsingDataCleanup;
      };
      const whitelist = (cleanSiteData: SiteDataType[]) => ({
        default: [
          {
            cleanSiteData,
            expression: 'localhost',
            listType: ListType.WHITE,
            storeId: 'default',
          },
        ],
      });
      beforeEach(() => {
        when(global.browser.contextualIdentities.query)
          .calledWith({})
          .mockResolvedValue([
            { cookieStoreId: 'firefox-container-1' },
          ] as never);
        when(global.browser.cookies.getAllCookieStores)
          .calledWith()
          .mockResolvedValue([] as never);
        when(global.browser.cookies.getAll)
          .calledWith(expect.any(Object))
          .mockResolvedValue([] as never);
        global.browser.browsingData.remove.mockImplementation(
          async (options: unknown) => {
            cleaned.push(options);
          },
        );
      });
      afterEach(() => {
        global.browser.browsingData.remove.mockReset();
      });

      it.each([
        [browserName.Chrome, '0', { origins: 'http://localhost:3000' }],
        [
          browserName.Firefox,
          'firefox-default',
          { hostnames: 'localhost:3000' },
        ],
      ])(
        'should clean the site data on their port, and then forget them (%s)',
        async (bName, storeId, address) => {
          await visit('http://localhost:3000', storeId);
          const result = await cleanUp({}, bName);
          const [[list, origin]] = Object.entries(address);
          expect(cleaned).toHaveLength(2);
          for (const options of cleaned) {
            expect(options).toMatchObject({
              [list]: expect.arrayContaining([origin]),
            });
          }
          expect(result.LocalStorage).toEqual(['localhost']);
          expect(getVisitedSites()).toEqual([]);
        },
      );

      it('should clean them in their container, and forget those of a removed one', async () => {
        global.browser.storage.local.get.mockResolvedValue({
          visitedSites: {
            'firefox-container-1': { 'https://a.com': [] },
            'firefox-container-2': { 'https://b.com': [] },
          },
        });
        await restoreVisitedSites();
        const result = await cleanUp({}, browserName.Firefox);
        expect(result.LocalStorage).toEqual(['a.com']);
        expect(cleaned).toContainEqual({
          cookieStoreId: 'firefox-container-1',
          hostnames: expect.arrayContaining(['a.com']),
        });
        expect(getVisitedSites()).toEqual([]);
      });

      it('should leave the site data of an open page alone', async () => {
        await visit('http://sub.domain.com', 'firefox-default');
        await cleanUp({}, browserName.Firefox);
        expect(cleaned).toEqual([]);
        expect(getVisitedSites()).toHaveLength(1);
      });

      it('should try again after a failure', async () => {
        await visit('http://localhost:3000');
        global.browser.browsingData.remove.mockRejectedValueOnce(
          new Error('test'),
        );
        await cleanUp();
        expect(cleaned).toHaveLength(1);
        await cleanUp();
        // Only the type that failed.
        expect(cleaned).toHaveLength(1);
        expect(getVisitedSites()).toEqual([]);
      });

      it('should clean a site that is no longer on the whitelist', async () => {
        await visit('http://localhost:3000');
        await cleanUp(whitelist([]));
        expect(cleaned).toEqual([]);
        await cleanUp();
        expect(cleaned).toHaveLength(2);
      });

      it('should clean what a listed site does not keep once per visit', async () => {
        await visit('http://localhost:3000');
        const lists = whitelist([SiteDataType.CACHE]);
        expect(await cleanUp(lists)).toMatchObject({
          Cache: ['localhost'],
          LocalStorage: [],
        });
        expect(await cleanUp(lists)).toMatchObject({ Cache: [] });
        expect(cleaned).toEqual([]);
      });

      it('should remember pages again that stay open while they are cleaned', async () => {
        await visit('http://sub.domain.com', 'firefox-default');
        await cleanUp({}, browserName.Firefox, {
          ...cleanupProperties,
          ignoreOpenTabs: true,
        });
        expect(cleaned).toHaveLength(2);
        expect(getVisitedSites().map((s) => s.preparedCookieDomain)).toContain(
          'http://sub.domain.com',
        );
      });
    });

    describe('via Firefox Browser / Common Functions', () => {
      const firefoxState = {
        ...sampleState,
        cache: {
          browserDetect: browserName.Firefox,
          platformOs: 'desktop',
        },
      };
      const firefoxDebugState = {
        ...firefoxState,
        settings: {
          ...firefoxState.settings,
          [SettingID.DEBUG_MODE]: {
            name: SettingID.DEBUG_MODE,
            value: true,
          },
        },
      };
      beforeEach(() => {
        global.browser.cookies.getAll.mockReset();
        global.browser.cookies.remove.mockReset();
        when(global.browser.cookies.remove)
          .calledWith(expect.any(Object))
          .mockResolvedValue({} as never);
        when(global.browser.contextualIdentities.query)
          .calledWith({})
          .mockResolvedValue([
            { cookieStoreId: 'firefox-container-1' },
          ] as never);
        when(global.browser.cookies.getAllCookieStores)
          .calledWith()
          .mockResolvedValue([{ id: 'firefox-default' }] as never);
        when(global.browser.cookies.getAll)
          .calledWith({
            firstPartyDomain: undefined,
            partitionKey: {},
            storeId: 'firefox-default',
          })
          .mockResolvedValue([
            mockCookie, // no list
            googleCookie, // greylist, opentab
            youtubeCookie, // whitelist
            yahooCookie, // no list
            openTabCookie, // opentab
            githubCookie, // greylist
          ] as never);
      });

      it('Regular clean, exclude open tabs.', async () => {
        const ffResult = await cleanCookiesOperation(
          firefoxState,
          cleanupProperties,
        );
        expect(
          global.browser.contextualIdentities.query,
        ).not.toHaveBeenCalled();
        expect(
          global.browser.extension.isAllowedIncognitoAccess,
        ).toHaveBeenCalledTimes(1);
        expect(global.browser.cookies.getAllCookieStores).toHaveBeenCalledTimes(
          1,
        );
        expect(global.browser.cookies.getAll).toHaveBeenCalledWith({
          firstPartyDomain: undefined,
          partitionKey: {},
          storeId: 'firefox-default',
        });
        expect(global.browser.cookies.getAll).not.toHaveBeenCalledWith(
          expect.objectContaining({ storeId: 'default' }),
        );
        expect(global.browser.cookies.remove).toHaveBeenCalledTimes(2);
        expect(global.browser.browsingData.remove).not.toHaveBeenCalled();
        expect(ffResult.cachedResults.dateTime).toBe(
          new Date('2020-06-01 12:34:56').toISOString(),
        );
        expect(ffResult.cachedResults.recentlyCleaned).toBe(2);
        expect(ffResult.setOfDeletedDomainCookies).toEqual([
          'test.com',
          'yahoo.com',
        ]);
      });

      it('If cleanupProperties is missing, presume Regular clean, exclude open tabs.', async () => {
        await cleanCookiesOperation(firefoxState);
        expect(global.browser.cookies.remove).toHaveBeenCalledTimes(2);
      });

      it('Browser Restart clean, exclude open tabs.', async () => {
        const ffResult = await cleanCookiesOperation(firefoxState, {
          ...cleanupProperties,
          greyCleanup: true,
        });
        expect(global.browser.cookies.remove).toHaveBeenCalledTimes(3);
        expect(ffResult.cachedResults.recentlyCleaned).toBe(3);
        expect(ffResult.setOfDeletedDomainCookies).toEqual([
          'test.com',
          'yahoo.com',
          'github.com',
        ]);
      });

      it('Browser Restart clean, include open tabs.', async () => {
        const ffResult = await cleanCookiesOperation(firefoxState, {
          greyCleanup: true,
          ignoreOpenTabs: true,
        });
        expect(global.browser.cookies.remove).toHaveBeenCalledTimes(5);
        expect(ffResult.cachedResults.recentlyCleaned).toBe(5);
        expect(ffResult.setOfDeletedDomainCookies).toEqual([
          'test.com',
          'google.com',
          'yahoo.com',
          'sub.domain.com',
          'github.com',
        ]);
      });

      it('Regular clean, include open tabs.', async () => {
        const ffResult = await cleanCookiesOperation(firefoxState, {
          ...cleanupProperties,
          ignoreOpenTabs: true,
        });
        expect(global.browser.cookies.remove).toHaveBeenCalledTimes(3);
        expect(ffResult.cachedResults.recentlyCleaned).toBe(3);
        expect(ffResult.setOfDeletedDomainCookies).toEqual([
          'test.com',
          'yahoo.com',
          'sub.domain.com',
        ]);
      });

      it('Regular clean, exclude open tabs, with only cookies in open tabs/whitelist.', async () => {
        when(global.browser.cookies.getAll)
          .calledWith({
            firstPartyDomain: undefined,
            partitionKey: {},
            storeId: 'firefox-default',
          })
          .mockResolvedValue([googleCookie, youtubeCookie] as never);
        const ffResult = await cleanCookiesOperation(
          firefoxState,
          cleanupProperties,
        );
        expect(global.browser.cookies.remove).not.toHaveBeenCalled();
        expect(ffResult.cachedResults.recentlyCleaned).toBe(0);
        expect(ffResult.setOfDeletedDomainCookies).toEqual([]);
      });

      it('Regular clean, exclude open tabs to catch errors during browser.cookies.getAll', async () => {
        when(global.browser.cookies.getAll)
          .calledWith(expect.any(Object))
          .mockRejectedValue(new Error('test') as never);
        await cleanCookiesOperation(firefoxState, cleanupProperties);
        expect(global.console.error).toHaveBeenCalledTimes(1);
      });

      it('Debug mode should sanitize cookie value', async () => {
        await cleanCookiesOperation(firefoxDebugState, cleanupProperties);
        const safeLog = spyLib.cadLog.mock.calls.find(
          ([arg]: [{ msg?: string }]) =>
            arg.msg?.includes('isSafeToCleanObjects Result'),
        );
        const markedLog = spyLib.cadLog.mock.calls.find(
          ([arg]: [{ msg?: string }]) =>
            arg.msg?.includes('Cookies markedForDeletion Result'),
        );
        expect(safeLog[0].x[0].cookie.value).toBe('***');
        expect(markedLog[0].x[0].cookie.value).toBe('***');
      });

      it('Regular clean, exclude open tabs to include errors during cleanCookies / browser.cookies.remove', async () => {
        when(global.browser.cookies.remove)
          .calledWith(expect.any(Object))
          .mockRejectedValue(new Error('test') as never);
        await cleanCookiesOperation(firefoxState, cleanupProperties);
        expect(spyLib.throwErrorNotification).toHaveBeenCalledTimes(1);
      });

      it('should include private cookieStores if extension allowed in private browsing mode', async () => {
        when(global.browser.extension.isAllowedIncognitoAccess)
          .calledWith()
          .mockResolvedValue(true as never);
        await cleanCookiesOperation(firefoxState, cleanupProperties);
        expect(global.browser.cookies.getAll).toHaveBeenCalledWith({
          firstPartyDomain: undefined,
          partitionKey: {},
          storeId: 'firefox-private',
        });
        expect(global.browser.cookies.getAll).not.toHaveBeenCalledWith(
          expect.objectContaining({ storeId: 'private' }),
        );
      });

      it('should not include sites from private containers in site data domains or notifications', async () => {
        when(global.browser.extension.isAllowedIncognitoAccess)
          .calledWith()
          .mockResolvedValue(true as never);
        when(global.browser.cookies.getAll)
          .calledWith({
            firstPartyDomain: undefined,
            partitionKey: {},
            storeId: 'firefox-private',
          })
          .mockResolvedValue([
            {
              ...mockCookie,
              domain: 'private.com',
              hostname: 'private.com',
              mainDomain: 'private.com',
              preparedCookieDomain: 'https://private.com/',
              storeId: 'firefox-private',
            },
          ] as never);
        const result = await cleanCookiesOperation(
          {
            ...firefoxState,
            settings: {
              ...firefoxState.settings,
              [SettingID.CLEANUP_CACHE]: {
                name: SettingID.CLEANUP_CACHE,
                value: true,
              },
            },
          },
          cleanupProperties,
        );
        expect(result.cachedResults.browsingDataCleanup.Cache).toEqual(
          expect.not.arrayContaining(['private.com']),
        );
        expect(result.setOfDeletedDomainCookies).toEqual(
          expect.not.arrayContaining(['private.com']),
        );
      });

      it('should not clean containers if contextualIdentities is disabled', async () => {
        when(global.browser.cookies.getAllCookieStores)
          .calledWith()
          .mockResolvedValue([
            { id: 'firefox-default' },
            { id: 'firefox-container-1' },
          ] as never);
        await cleanCookiesOperation(firefoxState, cleanupProperties);
        expect(global.browser.cookies.getAll).not.toHaveBeenCalledWith(
          expect.objectContaining({ storeId: 'firefox-container-1' }),
        );
      });

      it('Regular clean, exclude open tabs with contextualIdentities enabled', async () => {
        const contextState = {
          ...firefoxState,
          settings: {
            ...firefoxState.settings,
            [SettingID.CONTEXTUAL_IDENTITIES]: {
              name: SettingID.CONTEXTUAL_IDENTITIES,
              value: true,
            },
          },
        };
        await cleanCookiesOperation(contextState, cleanupProperties);
        expect(global.browser.cookies.getAll).toHaveBeenCalledWith({
          firstPartyDomain: undefined,
          partitionKey: {},
          storeId: 'firefox-container-1',
        });
      });

      it('should have youtube.com as part of domains that has cache cleared', async () => {
        const ffResult = await cleanCookiesOperation(
          {
            ...firefoxState,
            settings: {
              ...firefoxState.settings,
              [SettingID.CLEANUP_CACHE]: {
                name: SettingID.CLEANUP_CACHE,
                value: true,
              },
            },
          },
          cleanupProperties,
        );
        expect(
          ffResult.cachedResults.browsingDataCleanup[SiteDataType.CACHE],
        ).toEqual(expect.arrayContaining(['youtube.com']));
      });

      it('should clean an embedded cookie without the site data of its own open tab', async () => {
        const partitionKey = { topLevelSite: 'https://closed.com' };
        when(global.browser.cookies.getAll)
          .calledWith(expect.objectContaining({ storeId: 'firefox-default' }))
          .mockResolvedValue([
            { ...mockCookie, domain: 'facebook.com', partitionKey },
          ] as never);
        await cleanCookiesOperation(
          {
            ...firefoxState,
            settings: {
              ...firefoxState.settings,
              [SettingID.CLEANUP_LOCALSTORAGE]: {
                name: SettingID.CLEANUP_LOCALSTORAGE,
                value: true,
              },
            },
          },
          cleanupProperties,
        );
        expect(global.browser.cookies.remove).toHaveBeenCalledWith(
          expect.objectContaining({ partitionKey }),
        );
        expect(global.browser.browsingData.remove).not.toHaveBeenCalled();
      });

      it('should have test.com as part of domains that has localstorage cleared', async () => {
        const ffResult = await cleanCookiesOperation(
          {
            ...firefoxState,
            settings: {
              ...firefoxState.settings,
              [SettingID.CLEANUP_LOCALSTORAGE]: {
                name: SettingID.CLEANUP_LOCALSTORAGE,
                value: true,
              },
            },
          },
          cleanupProperties,
        );
        expect(
          ffResult.cachedResults.browsingDataCleanup[SiteDataType.LOCALSTORAGE],
        ).toEqual(expect.arrayContaining(['test.com']));
      });

      it('should clean multiple cookie stores concurrently while preserving deterministic order and per-store error isolation', async () => {
        const contextState = {
          ...firefoxState,
          cache: {
            ...firefoxState.cache,
            'firefox-default': 'default',
            'firefox-container-1': 'Personal',
          },
          settings: {
            ...firefoxState.settings,
            [SettingID.CONTEXTUAL_IDENTITIES]: {
              name: SettingID.CONTEXTUAL_IDENTITIES,
              value: true,
            },
          },
        };
        const containerCookie: CookiePropertiesCleanup = {
          ...mockCookie,
          domain: 'container.example',
          hostname: 'container.example',
          mainDomain: 'container.example',
          preparedCookieDomain: 'https://container.example/',
          storeId: 'firefox-container-1',
        };
        when(global.browser.cookies.getAll)
          .calledWith({
            firstPartyDomain: undefined,
            partitionKey: {},
            storeId: 'firefox-default',
          })
          .mockResolvedValue([mockCookie] as never);
        when(global.browser.cookies.getAll)
          .calledWith({
            firstPartyDomain: undefined,
            partitionKey: {},
            storeId: 'firefox-container-1',
          })
          .mockResolvedValue([containerCookie] as never);

        let rejectDefault!: (err: Error) => void;
        let resolveContainer!: (val: unknown) => void;
        let startedCount = 0;
        let markBothStarted!: () => void;
        const bothStarted = new Promise<void>((resolve) => {
          markBothStarted = resolve;
        });
        const onStart = () => {
          startedCount++;
          if (startedCount === 2) markBothStarted();
        };
        global.browser.cookies.remove.mockReset();
        when(global.browser.cookies.remove)
          .calledWith(expect.objectContaining({ storeId: 'firefox-default' }))
          .mockImplementationOnce(() => {
            onStart();
            return new Promise((_resolve, reject) => {
              rejectDefault = reject;
            }) as never;
          });
        when(global.browser.cookies.remove)
          .calledWith(
            expect.objectContaining({ storeId: 'firefox-container-1' }),
          )
          .mockImplementationOnce(() => {
            onStart();
            return new Promise((resolve) => {
              resolveContainer = resolve;
            }) as never;
          });

        const opPromise = cleanCookiesOperation(contextState, {
          greyCleanup: false,
          ignoreOpenTabs: true,
        });
        // Wait until both stores have started cookies.remove before either settles.
        await bothStarted;
        expect(global.browser.cookies.remove).toHaveBeenCalledTimes(2);

        // Settle second store first, then fail first store.
        resolveContainer({});
        rejectDefault(new Error('default-store-failed'));

        const result = await opPromise;
        expect(spyLib.throwErrorNotification).toHaveBeenCalledTimes(1);
        expect(Object.keys(result.cachedResults.storeIds)).toEqual([
          'firefox-container-1',
        ]);
        expect(result.setOfDeletedDomainCookies).toEqual([
          'container.example (Personal)',
        ]);
        expect(result.cachedResults.recentlyCleaned).toBe(1);
      });
    });

    describe('via Chrome Browser (Only specifics)', () => {
      const chromeState = {
        ...sampleState,
        cache: {
          browserDetect: browserName.Chrome,
        },
      };
      const chromeCookies = [
        { ...mockCookie, storeId: '0' },
        { ...googleCookie, storeId: '0' },
        { ...youtubeCookie, storeId: '0' },
        { ...yahooCookie, storeId: '0' },
      ];

      beforeEach(() => {
        when(global.browser.cookies.getAllCookieStores)
          .calledWith()
          .mockResolvedValue([{ id: '0' }] as never);
        when(global.browser.cookies.getAll)
          .calledWith({ partitionKey: {}, storeId: '0' })
          .mockResolvedValue(chromeCookies as never);
      });

      it('Regular clean, exclude open tabs (Chrome).', async () => {
        await cleanCookiesOperation(chromeState, cleanupProperties);
        expect(
          global.browser.extension.isAllowedIncognitoAccess,
        ).toHaveBeenCalledTimes(1);
        expect(global.browser.cookies.getAll).toHaveBeenCalledWith({
          partitionKey: {},
          storeId: '0',
        });
      });

      it('should include private cookieStores if extension allowed in incognito mode', async () => {
        when(global.browser.extension.isAllowedIncognitoAccess)
          .calledWith()
          .mockResolvedValue(true as never);
        await cleanCookiesOperation(chromeState, cleanupProperties);
        expect(global.browser.cookies.getAll).toHaveBeenCalledWith({
          partitionKey: {},
          storeId: '1',
        });
      });
    });
  });

  describe('cleanSiteData()', () => {
    afterEach(() => {
      spyCleanupService.removeSiteData.mockRestore();
    });
    const mockCleanReasonObj: CleanReasonObject = {
      cleanCookie: true,
      cookie: {
        ...youtubeCookie,
      },
      expression: {
        ...whiteListYoutube,
      },
      openTabStatus: OpenTabStatus.TabsWasNotIgnored,
      reason: ReasonClean.MatchedExpressionButNoCookieName,
    };
    const mockCleanReasonObjFile = {
      ...mockCleanReasonObj,
      cookie: {
        ...fileCookie,
      },
    };

    it('should return domains cleaned if there are domains to clean', async () => {
      const result = await cleanSiteData(
        sampleState,
        SiteDataType.CACHE,
        [
          {
            ...mockCleanReasonObj,
            expression: {
              ...whiteListYoutube,
            },
          },
        ],
        browserName.Firefox,
        false,
      );
      expect(result).toEqual(['youtube.com']);
    });

    it('should return empty array if no domains to clean', async () => {
      const result = await cleanSiteData(
        sampleState,
        SiteDataType.CACHE,
        [mockCleanReasonObjFile],
        browserName.Firefox,
        false,
      );
      expect(result).toEqual([]);
    });

    it('should return empty array if removeSiteData returned false', async () => {
      when(global.browser.browsingData.remove)
        .calledWith(expect.any(Object), expect.any(Object))
        .mockRejectedValue(new Error('test') as never);
      const result = await cleanSiteData(
        sampleState,
        SiteDataType.CACHE,
        [
          {
            ...mockCleanReasonObj,
            expression: {
              ...whiteListYoutube,
            },
          },
        ],
        browserName.Firefox,
        false,
      );
      expect(result).toEqual([]);
    });

    it.each([
      [SiteDataType.INDEXEDDB, { indexedDB: true }],
      [SiteDataType.LOCALSTORAGE, { localStorage: true }],
    ])(
      'should clean %s only in the container each site was used in',
      async (siteData, types) => {
        when(global.browser.browsingData.remove)
          .calledWith(expect.any(Object), expect.any(Object))
          .mockResolvedValue(undefined as never);
        const usedIn = (storeId: string, domain: string) => ({
          ...mockCleanReasonObj,
          cookie: { ...mockCookie, domain, storeId },
          reason: ReasonClean.NoMatchedExpression,
        });
        const result = await cleanSiteData(
          sampleState,
          siteData,
          [
            usedIn('firefox-default', 'www.a.com'),
            usedIn('firefox-container-1', 'www.b.com'),
          ],
          browserName.Firefox,
          false,
        );
        expect(global.browser.browsingData.remove.mock.calls).toEqual([
          [
            {
              cookieStoreId: 'firefox-default',
              hostnames: ['www.a.com', '.www.a.com'],
            },
            types,
          ],
          [
            {
              cookieStoreId: 'firefox-container-1',
              hostnames: ['www.b.com', '.www.b.com'],
            },
            types,
          ],
        ]);
        expect(result).toEqual(['www.a.com', 'www.b.com']);
      },
    );

    it('should call browserDetect if one in cache is undefined', async () => {
      const spyBrowserDetect = jest.spyOn(Lib, 'detectBrowser');
      await cleanSiteData(
        sampleState,
        SiteDataType.CACHE,
        [mockCleanReasonObj],
        undefined,
        false,
      );
      expect(spyBrowserDetect).toHaveBeenCalledTimes(1);
    });

    it('should deduplicate repeated domains and reuse a shared preparedDomainsCache', async () => {
      when(global.browser.browsingData.remove)
        .calledWith(expect.any(Object), expect.any(Object))
        .mockResolvedValue(undefined as never);
      const cache = new Map<string, string[]>();
      const dupes = [mockCleanReasonObj, { ...mockCleanReasonObj }];
      const first = await cleanSiteData(
        sampleState,
        SiteDataType.CACHE,
        dupes,
        browserName.Firefox,
        false,
        cache,
      );
      const second = await cleanSiteData(
        sampleState,
        SiteDataType.CACHE,
        dupes,
        browserName.Firefox,
        false,
        cache,
      );
      expect(first).toEqual(['youtube.com']);
      expect(second).toEqual(['youtube.com']);
      expect(spyLib.prepareCleanupDomains).toHaveBeenCalledTimes(1);
    });
  });

  describe('clearCookiesForThisDomain()', () => {
    afterEach(() => {
      global.browser.cookies.getAll.mockReset();
      global.browser.cookies.remove.mockReset();
      global.browser.notifications.create.mockReset();
      jest.useRealTimers();
    });
    const googleCookie2: CookiePropertiesCleanup = {
      ...googleCookie,
      name: 'SID',
    };

    const googleTab = {
      ...sampleTab,
      url: 'https://google.com',
    };

    beforeEach(() => {
      // The notification is shown for real; fake timers keep its clearing
      // timer from outliving the test.
      jest.useFakeTimers();
      when(global.browser.cookies.getAll)
        .calledWith({ domain: 'cad.invalid' })
        .mockResolvedValue([] as never);
      when(global.browser.i18n.getMessage)
        .calledWith(expect.any(String), [
          expect.any(Number),
          expect.any(Number),
        ])
        .mockReturnValue('0');
    });

    it.each([
      [true, '1'],
      [false, '0'],
    ])(
      'should use the cookie store of a Chrome tab (incognito: %s)',
      async (incognito, storeId) => {
        global.browser.cookies.getAll.mockResolvedValue([]);
        await clearCookiesForThisDomain(
          { ...initialState, cache: { browserDetect: browserName.Chrome } },
          { ...googleTab, cookieStoreId: undefined, incognito },
        );
        expect(global.browser.cookies.getAll).toHaveBeenCalledWith({
          domain: 'google.com',
          partitionKey: {},
          storeId,
        });
      },
    );

    it('should clean all cookies for active tab domain and show notification.', async () => {
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: 'google.com',
          partitionKey: {},
          storeId: 'firefox-default',
        })
        .mockResolvedValue([googleCookie, googleCookie2] as never);
      when(global.browser.cookies.remove)
        .calledWith(expect.anything())
        .mockResolvedValue({} as never);

      expect(await clearCookiesForThisDomain(initialState, googleTab)).toBe(
        true,
      );
      expect(global.browser.cookies.remove).toHaveBeenCalledTimes(2);
      expect(global.browser.notifications.create).toHaveBeenCalledTimes(1);
      expect(global.browser.i18n.getMessage.mock.calls[1][0]).toBe(
        'manualCleanSuccess',
      );
      expect(global.browser.i18n.getMessage.mock.calls[2][1]).toEqual([
        '2',
        '2',
      ]);
    });

    it('should just show notification if active tab domain has no cookies', async () => {
      when(global.browser.cookies.remove)
        .calledWith(expect.any(Object))
        .mockResolvedValue({} as never);
      when(global.browser.cookies.getAll)
        .calledWith(expect.any(Object))
        .mockResolvedValue([] as never);

      expect(await clearCookiesForThisDomain(initialState, googleTab)).toBe(
        false,
      );
      expect(global.browser.cookies.remove).toHaveBeenCalledTimes(0);
      expect(global.browser.notifications.create).toHaveBeenCalledTimes(1);
      expect(global.browser.i18n.getMessage.mock.calls[1][0]).toBe(
        'manualCleanNothing',
      );
    });

    it('should just show notification if active tab domain has only one cookie that for some reason cannot be cleared.', async () => {
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: 'google.com',
          partitionKey: {},
          storeId: 'firefox-default',
        })
        .mockResolvedValue([googleCookie] as never);
      when(global.browser.cookies.remove)
        .calledWith(expect.any(Object))
        .mockResolvedValue(null as never);

      expect(await clearCookiesForThisDomain(initialState, googleTab)).toBe(
        false,
      );
      expect(global.browser.cookies.remove).toHaveBeenCalledTimes(1);
      expect(global.browser.notifications.create).toHaveBeenCalledTimes(1);
      expect(global.browser.i18n.getMessage.mock.calls[1][0]).toBe(
        'manualCleanSuccess',
      );
      // browser.i18n.getMessage for number of cookies cleaned.
      expect(global.browser.i18n.getMessage.mock.calls[2][1]).toEqual([
        '0',
        '1',
      ]);
    });
  });

  describe('clearLocalStorageForThisDomain()', () => {
    const tabWithId = { ...sampleTab, id: 7 };
    // Notifications are shown for real; fake timers keep their clearing
    // timers from outliving the test.
    beforeEach(() => {
      jest.useFakeTimers();
    });
    afterEach(() => {
      jest.useRealTimers();
    });
    it('should clear localstorage of the tab (via scripting.executeScript)', async () => {
      when(global.browser.scripting.executeScript)
        .calledWith(expect.any(Object))
        .mockResolvedValue([{ result: { local: 2, session: 0 } }] as never);
      expect(
        await clearLocalStorageForThisDomain(initialState, tabWithId),
      ).toBe(true);
      expect(global.browser.scripting.executeScript).toHaveBeenCalledTimes(1);
      expect(global.browser.notifications.create).toHaveBeenCalledTimes(1);
    });
    it('should target the given tab id', async () => {
      when(global.browser.scripting.executeScript)
        .calledWith(expect.any(Object))
        .mockResolvedValue([{ result: { local: 1, session: 1 } }] as never);
      await clearLocalStorageForThisDomain(initialState, tabWithId);
      expect(
        global.browser.scripting.executeScript.mock.calls[0][0].target,
      ).toEqual({ tabId: 7 });
    });
    it('should fail with an error notification if the tab has no id', async () => {
      spyLib.sleep.mockResolvedValueOnce(undefined);
      expect(
        await clearLocalStorageForThisDomain(initialState, {
          ...sampleTab,
          id: undefined,
        }),
      ).toBe(false);
      expect(global.browser.scripting.executeScript).not.toHaveBeenCalled();
      expect(spyLib.throwErrorNotification).toHaveBeenCalledTimes(1);
    });
    it('should show error notification if browser.scripting.executeScript threw an error', async () => {
      spyLib.sleep.mockResolvedValueOnce(undefined);
      when(global.browser.scripting.executeScript)
        .calledWith(expect.any(Object))
        .mockRejectedValue(new Error('test') as never);
      expect(
        await clearLocalStorageForThisDomain(initialState, tabWithId),
      ).toBe(false);
      expect(global.browser.scripting.executeScript).toHaveBeenCalledTimes(1);
      expect(spyLib.throwErrorNotification).toHaveBeenCalledTimes(1);
      expect(spyLib.showNotification).toHaveBeenCalledTimes(1);
    });
    it('should only show the no cleanup done notification if browser.scripting.executeScript threw a non-error type', async () => {
      spyLib.sleep.mockResolvedValueOnce(undefined);
      when(global.browser.scripting.executeScript)
        .calledWith(expect.any(Object))
        .mockRejectedValue('error' as never);
      expect(
        await clearLocalStorageForThisDomain(initialState, tabWithId),
      ).toBe(false);
      expect(global.browser.scripting.executeScript).toHaveBeenCalledTimes(1);
      expect(spyLib.throwErrorNotification).not.toHaveBeenCalled();
      expect(spyLib.showNotification).toHaveBeenCalledTimes(1);
    });
  });

  describe('clearSiteDataForThisDomain()', () => {
    // Notifications are shown for real; fake timers keep their clearing
    // timers from outliving the test.
    beforeEach(() => {
      jest.useFakeTimers();
    });
    afterEach(() => {
      jest.useRealTimers();
    });
    it('should return false if hostname is empty', async () => {
      expect(
        await clearSiteDataForThisDomain(initialState, 'All', '', sampleTab),
      ).toBe(false);
    });
    it('should return false if hostname only has whitespaces', async () => {
      expect(
        await clearSiteDataForThisDomain(
          initialState,
          SiteDataType.CACHE,
          '  ',
          sampleTab,
        ),
      ).toBe(false);
    });
    it.each([browserName.Chrome, browserName.Firefox])(
      'should leave regular windows alone when cleaning a private tab (%s)',
      async (browserDetect) => {
        expect(
          await clearSiteDataForThisDomain(
            { ...initialState, cache: { browserDetect } },
            SiteDataType.INDEXEDDB,
            'example.com',
            { ...sampleTab, incognito: true },
          ),
        ).toBe(false);
        expect(global.browser.browsingData.remove).not.toHaveBeenCalled();
      },
    );
    it('should report only the types that were cleaned', async () => {
      const { getMessage } = global.browser.i18n;
      const { remove } = global.browser.browsingData;
      remove.mockImplementation(
        async (_: unknown, types: { cache?: boolean }) => {
          if (!types.cache) throw new Error('test');
        },
      );
      expect(
        await clearSiteDataForThisDomain(
          initialState,
          'All',
          'example.com',
          sampleTab,
        ),
      ).toBe(true);
      expect(getMessage).toHaveBeenCalledWith('cacheText');
      expect(getMessage).not.toHaveBeenCalledWith('indexedDBText');
      expect(spyLib.showNotification).toHaveBeenCalledTimes(1);
      remove.mockReset();
    });
    it.each(['All', SiteDataType.CACHE] as const)(
      'should not report success when cleaning %s failed',
      async (siteData) => {
        const { remove } = global.browser.browsingData;
        remove.mockRejectedValue(new Error('test'));
        expect(
          await clearSiteDataForThisDomain(
            initialState,
            siteData,
            'example.com',
            sampleTab,
          ),
        ).toBe(false);
        expect(spyLib.showNotification).not.toHaveBeenCalled();
        remove.mockReset();
      },
    );
    it('should only clean the container of the tab', async () => {
      await clearSiteDataForThisDomain(
        { ...initialState, cache: { browserDetect: browserName.Firefox } },
        SiteDataType.INDEXEDDB,
        'www.example.com',
        { ...sampleTab, cookieStoreId: 'firefox-container-1' },
      );
      expect(global.browser.browsingData.remove).toHaveBeenCalledWith(
        {
          cookieStoreId: 'firefox-container-1',
          hostnames: ['www.example.com', '.www.example.com'],
        },
        { indexedDB: true },
      );
    });
    it.each([
      [
        browserName.Chrome,
        'origins',
        ['http://localhost', 'http://localhost:3000'],
      ],
      [browserName.Firefox, 'hostnames', ['localhost', 'localhost:3000']],
    ])(
      'should also clean a site with a port (%s)',
      async (browserDetect, listName, sites) => {
        await clearSiteDataForThisDomain(
          { ...initialState, cache: { browserDetect } },
          SiteDataType.INDEXEDDB,
          'localhost',
          { ...sampleTab, url: 'http://localhost:3000/app' },
        );
        expect(global.browser.browsingData.remove).toHaveBeenCalledWith(
          expect.objectContaining({
            [listName]: expect.arrayContaining(sites),
          }),
          expect.any(Object),
        );
      },
    );
  });

  describe('filterSiteData()', () => {
    it('should return false for a blank cookie hostname', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...mockCookie,
          hostname: '',
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.NoMatchedExpression,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.CACHE);
      expect(result).toBe(false);
    });

    it('should return true because of no matched expression', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...mockCookie,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.NoMatchedExpression,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.CACHE);
      expect(result).toBe(true);
    });
    it('should return true because of no matched expression on a CAD Cookie', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...mockCookie,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.CADSiteDataCookie,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.CACHE);
      expect(result).toBe(true);
    });
    it('should return true for an expired cookie without any expression', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...mockCookie,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.ExpiredCookie,
      };
      expect(filterSiteData(cleanReasonObj, SiteDataType.CACHE)).toBe(true);
    });
    it('should return false for a reason that is not a no-list cleanup, even without an expression', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...mockCookie,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.MatchedExpressionButNoCookieName,
      };
      expect(filterSiteData(cleanReasonObj, SiteDataType.CACHE)).toBe(false);
    });
    it('should return true because of no matched expression on a CAD Cookie on restart', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...mockCookie,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.CADSiteDataCookieRestart,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.CACHE);
      expect(result).toBe(true);
    });
    it('should return true because of matched expression on a CAD Cookie on restart', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...mockCookie,
        },
        expression: {
          ...restartListCleanTest,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.CADSiteDataCookieRestart,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.CACHE);
      expect(result).toBe(true);
    });

    it('should return false because of a matched expression but cleanLocalStorage was undefined', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...youtubeCookie,
        },
        expression: {
          ...whiteListYoutube,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonKeep.MatchedExpression,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.LOCALSTORAGE);
      expect(result).toBe(false);
    });

    it('should return true because of a matched expression but do not keep localstorage', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...youtubeCookie,
        },
        expression: {
          ...whiteListYoutube,
          cleanSiteData: [SiteDataType.LOCALSTORAGE],
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonKeep.MatchedExpression,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.LOCALSTORAGE);
      expect(result).toBe(true);
    });

    it('should return false because of a matched expression but do not keep localstorage + in an open tab', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...youtubeCookie,
        },
        expression: {
          ...whiteListYoutube,
          cleanSiteData: [SiteDataType.LOCALSTORAGE],
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonKeep.OpenTabs,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.LOCALSTORAGE);
      expect(result).toBe(false);
    });

    it('should skip cadLog allocations if debug is off', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...mockCookie,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.NoMatchedExpression,
      };
      filterSiteData(cleanReasonObj, SiteDataType.CACHE);
      expect(spyLib.cadLog).not.toHaveBeenCalled();
    });
    it('should sanitize cookie value in cadLog if debug is on', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...mockCookie,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.NoMatchedExpression,
      };
      filterSiteData(cleanReasonObj, SiteDataType.CACHE, true);
      expect(
        spyLib.cadLog.mock.calls[0][0].x.CleanReasonObject.cookie.value,
      ).toEqual('***');
    });
    it('should return false because of greyList expression for localstorage', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...restartCleanCookie,
        },
        expression: {
          ...restartListCleanTest,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonKeep.MatchedExpression,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.LOCALSTORAGE);
      expect(result).toBe(false);
    });
    it('should return true because of greyList expression for localstorage and is restart cleanup mode', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...restartCleanCookie,
        },
        expression: {
          ...restartListCleanTest,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.StartupCleanupAndGreyList,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.LOCALSTORAGE);
      expect(result).toBe(true);
    });
    it('should return false because of whiteList expression with localstorage checked and is restart cleanup mode', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...mockCookie,
        },
        expression: {
          ...whiteListAllExceptTwitter,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.CADSiteDataCookieRestart,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.LOCALSTORAGE);
      expect(result).toBe(false);
    });
    it('should return true because of whiteList expression with localstorage unchecked and is restart cleanup mode', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...mockCookie,
        },
        expression: {
          ...whiteListAllExceptTwitter,
          cleanSiteData: [SiteDataType.LOCALSTORAGE],
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.CADSiteDataCookieRestart,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.LOCALSTORAGE);
      expect(result).toBe(true);
    });
    it('should return true because of greyList expression for localstorage, unchecked localstorage and is not restart cleanup.', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...restartCleanCookie,
        },
        expression: {
          ...restartListCleanTest,
          cleanSiteData: [SiteDataType.LOCALSTORAGE],
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonKeep.MatchedExpression,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.LOCALSTORAGE);
      expect(result).toBe(true);
    });
    it('should return true because of greyList expression for localstorage, checked localstorage and is restart cleanup with expired cookie.', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...restartCleanCookie,
        },
        expression: {
          ...restartListCleanTest,
          cleanSiteData: [SiteDataType.LOCALSTORAGE],
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.ExpiredCookieRestart,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.LOCALSTORAGE);
      expect(result).toBe(true);
    });
    it('should return true because of greyList expression for localstorage, checked localstorage (always clean) and is expired cookie but not restart cleanup.', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...restartCleanCookie,
        },
        expression: {
          ...restartListCleanTest,
          cleanSiteData: [SiteDataType.LOCALSTORAGE],
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.ExpiredCookie,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.LOCALSTORAGE);
      expect(result).toBe(true);
    });
    it('should return false because of greyList expression and is not restart cleanup but has expired cookie.', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...restartCleanCookie,
        },
        expression: {
          ...restartListCleanTest,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.ExpiredCookie,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.LOCALSTORAGE);
      expect(result).toBe(false);
    });
    it('should return true because of restart cleanup and is expired cookie on restart.  Edge case => usually notInAnyList takes precidence already.', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...restartCleanCookie,
        },
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.ExpiredCookieRestart,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.LOCALSTORAGE);
      expect(result).toBe(true);
    });
    it('should return false because of whitelist expression and is expired cookie.', () => {
      const cleanReasonObj: CleanReasonObject = {
        cleanCookie: true,
        cookie: {
          ...mockCookie,
        },
        expression: whiteListAllExceptTwitter,
        openTabStatus: OpenTabStatus.TabsWasNotIgnored,
        reason: ReasonClean.ExpiredCookie,
      };
      const result = filterSiteData(cleanReasonObj, SiteDataType.LOCALSTORAGE);
      expect(result).toBe(false);
    });
  });

  describe('isSafeToClean()', () => {
    const cleanupProperties = {
      cachedResults: {
        dateTime: '',
        recentlyCleaned: 0,
      },
      greyCleanup: false,
      hostnamesDeleted: new Set(),
      ignoreOpenTabs: false,
      openTabDomains: { 'firefox-default': ['example.com', 'mozilla.org'] },
      setOfDeletedDomainCookies: new Set(),
    };
    const expiredState = {
      ...sampleState,
      settings: {
        ...sampleState.settings,
        [SettingID.CLEAN_EXPIRED]: {
          name: SettingID.CLEAN_EXPIRED,
          value: true,
        },
      },
    };

    it('should return true for yahoo.com', () => {
      const cookieProperty: CookiePropertiesCleanup = {
        ...mockCookie,
        hostname: 'yahoo.com',
        mainDomain: 'yahoo.com',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonClean.NoMatchedExpression);
      expect(result.cleanCookie).toBe(true);
    });

    it('should return false for youtube.com', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'youtube.com',
        mainDomain: 'youtube.com',
      };
      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonKeep.MatchedExpression);
      expect(result.cleanCookie).toBe(false);
    });

    it('should return true for sub.youtube.com', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'sub.youtube.com',
        mainDomain: 'youtube.com',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonClean.NoMatchedExpression);
      expect(result.cleanCookie).toBe(true);
    });

    it('should return false for google.com', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'google.com',
        mainDomain: 'google.com',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonKeep.MatchedExpression);
      expect(result.cleanCookie).toBe(false);
    });

    it('should return true for google.com in Personal', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'google.com',
        mainDomain: 'google.com',
        storeId: 'firefox-container-1',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonClean.NoMatchedExpression);
      expect(result.cleanCookie).toBe(true);
    });

    it('should return false for example.com because of opentab', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'example.com',
        mainDomain: 'example.com',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonKeep.OpenTabs);
      expect(result.cleanCookie).toBe(false);
    });

    it('should return false for sub.example.com', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'sub.example.com',
        mainDomain: 'example.com',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonKeep.OpenTabs);
      expect(result.openTabStatus).toBe(OpenTabStatus.TabsWasNotIgnored);
      expect(result.cleanCookie).toBe(false);
    });

    it.each([
      ['keep', 'pay.com', 'https://example.com', ReasonKeep.OpenTabs],
      [
        'clean',
        'example.com',
        'https://closed.com',
        ReasonClean.NoMatchedExpression,
      ],
    ])(
      'should %s a cookie of %s embedded in %s, by whether that page is open',
      (_, hostname, topLevelSite, reason) => {
        const result = isSafeToClean(
          sampleState,
          {
            ...mockCookie,
            hostname,
            mainDomain: hostname,
            partitionKey: { topLevelSite },
          },
          cleanupProperties,
        );
        expect(result.reason).toBe(reason);
      },
    );

    it('should return true for sub.example.com because tabs were ignored', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'sub.example.com',
        mainDomain: 'example.com',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
        ignoreOpenTabs: true,
        openTabDomains: {},
      });
      expect(result.reason).toBe(ReasonClean.NoMatchedExpression);
      expect(result.openTabStatus).toBe(OpenTabStatus.TabsWereIgnored);
      expect(result.cleanCookie).toBe(true);
    });

    it('should return true for Facebook in Personal onStartup with Facebook in the Greylist', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'facebook.com',
        mainDomain: 'facebook.com',
        storeId: 'firefox-container-1',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
        greyCleanup: true,
      });
      expect(result.reason).toBe(ReasonClean.StartupCleanupAndGreyList);
      expect(result.cleanCookie).toBe(true);
    });

    it('should return true for startup cleanup and no matched expression', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'nomatch.com',
        mainDomain: 'nomatch.com',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
        greyCleanup: true,
      });
      expect(result.reason).toBe(ReasonClean.StartupNoMatchedExpression);
      expect(result.cleanCookie).toBe(true);
    });

    it('should return false for examplewithcookiename.com because it has a cookie name in the list (keepAllCookies: false)', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'examplewithcookiename.com',
        mainDomain: 'examplewithcookiename.com',
        name: 'in-cookie-names',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonKeep.MatchedExpression);
      expect(result.cleanCookie).toBe(false);
    });

    it('should return true for examplewithcookiename.com because it does not have a cookie name in the list (keepAllCookies: false)', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'examplewithcookiename.com',
        mainDomain: 'examplewithcookiename.com',
        name: 'not-in-cookie-names',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonClean.MatchedExpressionButNoCookieName);
      expect(result.cleanCookie).toBe(true);
    });

    it('should return false for example-with-cookie-name-clean-all-cookies-true.com because of (keepAllCookies: true)', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'example-with-cookie-name-clean-all-cookies-true.com',
        mainDomain: 'example-with-cookie-name-clean-all-cookies-true.com',
        name: 'not-in-cookie-names',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonKeep.MatchedExpression);
      expect(result.cleanCookie).toBe(false);
    });

    it('should return false for examplewithcookiename.com because it has a cookie name in the list (Startup)', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'examplewithcookiename.com',
        mainDomain: 'examplewithcookiename.com',
        name: 'in-cookie-names',
        storeId: 'firefox-container-1',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
        greyCleanup: true,
      });
      expect(result.reason).toBe(ReasonKeep.MatchedExpression);
      expect(result.cleanCookie).toBe(false);
    });

    it('should return true for examplewithcookiename.com because it does not have a cookie name in the list (Startup)', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'examplewithcookiename.com',
        mainDomain: 'examplewithcookiename.com',
        name: 'not-in-cookie-names',
        storeId: 'firefox-container-1',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
        greyCleanup: true,
      });
      expect(result.reason).toBe(ReasonClean.StartupCleanupAndGreyList);
      expect(result.cleanCookie).toBe(true);
    });

    it('should return true for expired cookie if cleanExpiredCookies is enabled', () => {
      const cookieProperty = {
        ...mockCookie,
        expirationDate: 12345,
        session: false,
      };

      const result = isSafeToClean(
        expiredState,
        cookieProperty,
        cleanupProperties,
      );
      expect(result.reason).toBe(ReasonClean.ExpiredCookie);
      expect(result.cleanCookie).toBe(true);
    });

    it('should return false for session cookie if cleanExpiredCookies is enabled', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'sub.google.com',
        mainDomain: 'google.com',
      };

      const result = isSafeToClean(expiredState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonKeep.MatchedExpression);
      expect(result.cleanCookie).toBe(false);
    });

    it('should include cleanSiteData if expired cookie matched an expression', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'youtube.com',
        mainDomain: 'youtube.com',
        expirationDate: 12345,
        session: false,
      };
      const result = isSafeToClean(
        expiredState,
        cookieProperty,
        cleanupProperties,
      );
      expect(result.reason).toBe(ReasonClean.ExpiredCookie);
      expect(result.expression?.cleanSiteData).not.toBeUndefined();
    });

    it('should include cleanSiteData if expired cookie matched an expression on restart cleanup', () => {
      const cookieProperty = {
        ...mockCookie,
        hostname: 'youtube.com',
        mainDomain: 'youtube.com',
        expirationDate: 12345,
        session: false,
      };
      const result = isSafeToClean(expiredState, cookieProperty, {
        ...cleanupProperties,
        greyCleanup: true,
      });
      expect(result.reason).toBe(ReasonClean.ExpiredCookieRestart);
      expect(result.expression?.cleanSiteData).not.toBeUndefined();
    });

    it('should return true if cookie was created through CAD with matching WHITE expression and at least one browsingData type for cleanup', () => {
      const cookieProperty = {
        ...mockCookie,
        name: CADCOOKIENAME,
        hostname: 'youtube.com',
        mainDomain: 'youtube.com',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonClean.CADSiteDataCookie);
      expect(result.cleanCookie).toBe(true);
    });

    it('should return true if cookie was created through CAD with matching GREY expression and at least one browsingData type for cleanup and is browser restart', () => {
      const cookieProperty = {
        ...mockCookie,
        name: CADCOOKIENAME,
        hostname: 'google.com',
        mainDomain: 'google.com',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
        greyCleanup: true,
      });
      expect(result.reason).toBe(ReasonClean.CADSiteDataCookieRestart);
      expect(result.cleanCookie).toBe(true);
    });

    it('should return true if cookie was created through CAD with matching GREY expression and at least one browsingData type for instant cleanup (unchecked) but not during browser restart', () => {
      const cookieProperty = {
        ...mockCookie,
        name: CADCOOKIENAME,
        hostname: 'restart.clean',
        mainDomain: 'restart.clean',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonClean.CADSiteDataCookie);
      expect(result.cleanCookie).toBe(true);
    });
    it('should return false if cookie was created through CAD with matching GREY expression and none of the browsing data types are unchecked and is not browser restart', () => {
      const cookieProperty = {
        ...mockCookie,
        name: CADCOOKIENAME,
        hostname: 'restart.clean.all',
        mainDomain: 'restart.clean.all',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonKeep.MatchedExpression);
      expect(result.cleanCookie).toBe(false);
    });
    it('should return false if cookie was created through CAD with matching GREY expression and an empty "cleanSiteData" array and is not browser restart', () => {
      const cookieProperty = {
        ...mockCookie,
        name: CADCOOKIENAME,
        hostname: 'another.restart.clean.all',
        mainDomain: 'another.restart.clean.all',
      };

      const result = isSafeToClean(sampleState, cookieProperty, {
        ...cleanupProperties,
      });
      expect(result.reason).toBe(ReasonKeep.MatchedExpression);
      expect(result.cleanCookie).toBe(false);
    });

    it('should skip cadLog when debug mode is disabled', () => {
      spyLib.cadLog.mockClear();
      isSafeToClean(sampleState, mockCookie, cleanupProperties);
      expect(spyLib.cadLog).not.toHaveBeenCalled();
    });

    it('should log via cadLog when debug mode is enabled across clean reasons', () => {
      const debugState = {
        ...expiredState,
        settings: {
          ...expiredState.settings,
          [SettingID.DEBUG_MODE]: { name: SettingID.DEBUG_MODE, value: true },
        },
      };
      spyLib.cadLog.mockClear();
      // CAD cookie
      isSafeToClean(
        debugState,
        {
          ...mockCookie,
          name: CADCOOKIENAME,
          hostname: 'youtube.com',
          mainDomain: 'youtube.com',
        },
        cleanupProperties,
      );
      // Expired cookie
      isSafeToClean(
        debugState,
        { ...mockCookie, expirationDate: 12345, session: false },
        cleanupProperties,
      );
      // Startup unmatched
      isSafeToClean(
        debugState,
        { ...mockCookie, hostname: 'nomatch.com', mainDomain: 'nomatch.com' },
        { ...cleanupProperties, greyCleanup: true },
      );
      // Startup greylist
      isSafeToClean(
        debugState,
        {
          ...mockCookie,
          hostname: 'facebook.com',
          mainDomain: 'facebook.com',
          storeId: 'firefox-container-1',
        },
        { ...cleanupProperties, greyCleanup: true },
      );
      // Unchecked cookie name
      isSafeToClean(
        debugState,
        {
          ...mockCookie,
          hostname: 'examplewithcookiename.com',
          mainDomain: 'examplewithcookiename.com',
          name: 'other',
        },
        cleanupProperties,
      );
      expect(spyLib.cadLog).toHaveBeenCalled();
    });
  });

  describe('otherBrowsingDataCleanup()', () => {
    const ffState = {
      ...initialState,
      cache: {
        browserDetect: browserName.Firefox,
        platformOs: 'desktop',
      },
    };
    const cacheState = {
      ...ffState,
      settings: {
        ...initialState.settings,
        [SettingID.CLEANUP_CACHE]: {
          name: SettingID.CLEANUP_CACHE,
          value: true,
        },
      },
    };
    const indexedDBState = {
      ...ffState,
      settings: {
        ...initialState.settings,
        [SettingID.CLEANUP_INDEXEDDB]: {
          name: SettingID.CLEANUP_INDEXEDDB,
          value: true,
        },
      },
    };
    const localStorageState = {
      ...ffState,
      settings: {
        ...initialState.settings,
        [SettingID.CLEANUP_LOCALSTORAGE]: {
          name: SettingID.CLEANUP_LOCALSTORAGE,
          value: true,
        },
      },
    };
    const serviceWorkersState = {
      ...ffState,
      settings: {
        ...initialState.settings,
        [SettingID.CLEANUP_SERVICEWORKERS]: {
          name: SettingID.CLEANUP_SERVICEWORKERS,
          value: true,
        },
      },
    };

    beforeEach(() => {
      when(global.browser.browsingData.remove)
        .calledWith(expect.any(Object), expect.any(Object))
        .mockResolvedValue(undefined as never);
    });

    it('should return empty object if no other browsingData cleanup setting was enabled.', async () => {
      await otherBrowsingDataCleanup(ffState, []);
      expect(spyCleanupService.cleanSiteData).not.toHaveBeenCalled();
    });

    const sites: [string, State][] = [
      ['Cache', cacheState],
      ['IndexedDB', indexedDBState],
      ['LocalStorage', localStorageState],
      ['ServiceWorkers', serviceWorkersState],
    ];

    it('should not call cleanSiteData in Firefox for Android, even with every site data setting enabled', async () => {
      await otherBrowsingDataCleanup(
        {
          ...ffState,
          settings: {
            ...ffState.settings,
            ...Object.fromEntries(
              [
                SettingID.CLEANUP_CACHE,
                SettingID.CLEANUP_INDEXEDDB,
                SettingID.CLEANUP_LOCALSTORAGE,
                SettingID.CLEANUP_SERVICEWORKERS,
              ].map((name) => [name, { name, value: true }]),
            ),
          },
          cache: {
            browserDetect: browserName.Firefox,
            platformOs: 'android',
          },
        },
        [],
      );
      expect(spyCleanupService.cleanSiteData).not.toHaveBeenCalled();
    });

    describe.each(sites)('%s', (_, enabledState) => {
      it('should call cleanSiteData in Firefox if its setting is true', async () => {
        await otherBrowsingDataCleanup(enabledState, []);
        expect(spyCleanupService.cleanSiteData).toHaveBeenCalledTimes(1);
      });

      it('should call cleanSiteData in Chrome if its setting is true', async () => {
        await otherBrowsingDataCleanup(
          {
            ...enabledState,
            cache: {
              browserDetect: browserName.Chrome,
            },
          },
          [],
        );
        expect(spyCleanupService.cleanSiteData).toHaveBeenCalledTimes(1);
      });
    });

    it('should clean every enabled site data type, in order', async () => {
      await otherBrowsingDataCleanup(
        {
          ...ffState,
          settings: {
            ...initialState.settings,
            [SettingID.CLEANUP_CACHE]: {
              name: SettingID.CLEANUP_CACHE,
              value: true,
            },
            [SettingID.CLEANUP_SERVICEWORKERS]: {
              name: SettingID.CLEANUP_SERVICEWORKERS,
              value: true,
            },
          },
        },
        [],
      );
      expect(
        spyCleanupService.cleanSiteData.mock.calls.map(
          ([, sd]: [unknown, string]) => sd,
        ),
      ).toEqual([SiteDataType.CACHE, SiteDataType.SERVICEWORKERS]);
    });

    it('should share prepared cleanup domains across all enabled site data types', async () => {
      const objects: CleanReasonObject[] = [
        {
          cleanCookie: true,
          cookie: { ...mockCookie, domain: '.shared.com' },
          openTabStatus: OpenTabStatus.TabsWasNotIgnored,
          reason: ReasonClean.NoMatchedExpression,
        },
      ];
      await otherBrowsingDataCleanup(
        {
          ...ffState,
          settings: {
            ...initialState.settings,
            [SettingID.CLEANUP_CACHE]: {
              name: SettingID.CLEANUP_CACHE,
              value: true,
            },
            [SettingID.CLEANUP_LOCALSTORAGE]: {
              name: SettingID.CLEANUP_LOCALSTORAGE,
              value: true,
            },
            [SettingID.CLEANUP_INDEXEDDB]: {
              name: SettingID.CLEANUP_INDEXEDDB,
              value: true,
            },
          },
        },
        objects,
      );
      expect(spyLib.prepareCleanupDomains).toHaveBeenCalledTimes(1);
    });
  });

  describe('prepareCookie()', () => {
    it('should call all three relevant functions by default and skip cadLog when debug is false', () => {
      spyLib.cadLog.mockClear();
      prepareCookie(mockCookie as browser.cookies.Cookie);
      expect(spyLib.prepareCookieDomain).toHaveBeenCalledTimes(1);
      expect(spyLib.getHostname).toHaveBeenCalledTimes(1);
      expect(spyLib.extractMainDomain).toHaveBeenCalledTimes(1);
      expect(spyLib.cadLog).not.toHaveBeenCalled();
    });

    it('should only call one function for all three properties if it is a local file', () => {
      const mockFileCookie = {
        ...mockCookie,
        domain: '',
        path: '/folder/file.html',
      };

      const result = prepareCookie(mockFileCookie as browser.cookies.Cookie);
      expect(spyLib.prepareCookieDomain).toHaveBeenCalledTimes(1);
      expect(spyLib.getHostname).not.toHaveBeenCalled();
      expect(spyLib.extractMainDomain).not.toHaveBeenCalled();

      expect(result.preparedCookieDomain).toBe('file:///folder/file.html');
      expect(result.hostname).toBe('file:///folder/file.html');
      expect(result.mainDomain).toBe('file:///folder/file.html');
    });
  });

  describe('removeSiteData()', () => {
    it('should use hostnames for domains if removal is in firefox', async () => {
      await removeSiteData(
        sampleState,
        SiteDataType.CACHE,
        browserName.Firefox,
        ['test'],
        false,
      );
      expect(global.browser.browsingData.remove).toHaveBeenCalledWith(
        expect.objectContaining({ hostnames: ['test'] }),
        expect.any(Object),
      );
    });

    it('should use origins for domains if removal is in Chrome', async () => {
      await removeSiteData(
        sampleState,
        SiteDataType.CACHE,
        browserName.Chrome,
        ['test'],
        false,
      );
      expect(global.browser.browsingData.remove).toHaveBeenCalledWith(
        expect.objectContaining({ origins: ['test'] }),
        expect.any(Object),
      );
    });
    it.each([
      [
        browserName.Chrome,
        SiteDataType.CACHE,
        { cache: true, cacheStorage: true },
      ],
      [
        browserName.Chrome,
        SiteDataType.INDEXEDDB,
        { fileSystems: true, indexedDB: true },
      ],
      // Firefox rejects a request with a type it does not know.
      [browserName.Firefox, SiteDataType.CACHE, { cache: true }],
      [browserName.Firefox, SiteDataType.INDEXEDDB, { indexedDB: true }],
    ])(
      'should also clear the files sites store where the browser can (%s, %s)',
      async (bName, siteData, types) => {
        await removeSiteData(sampleState, siteData, bName, ['test'], false);
        expect(global.browser.browsingData.remove).toHaveBeenCalledWith(
          expect.any(Object),
          types,
        );
      },
    );
    it.each([
      [
        browserName.Firefox,
        SiteDataType.INDEXEDDB,
        { cookieStoreId: 'firefox-container-1', hostnames: ['test'] },
      ],
      [
        browserName.Firefox,
        SiteDataType.SERVICEWORKERS,
        { hostnames: ['test'] },
      ],
      [browserName.Chrome, SiteDataType.INDEXEDDB, { origins: ['test'] }],
    ])(
      'should not name a container where the browser would reject it (%s, %s)',
      async (bName, siteData, options) => {
        await removeSiteData(
          sampleState,
          siteData,
          bName,
          ['test'],
          false,
          false,
          'firefox-container-1',
        );
        expect(global.browser.browsingData.remove).toHaveBeenCalledWith(
          options,
          expect.any(Object),
        );
      },
    );
    it('should return false if an error occurred', async () => {
      when(global.browser.browsingData.remove)
        .calledWith(expect.any(Object), expect.any(Object))
        .mockRejectedValue(new Error('test') as never);
      expect(
        await removeSiteData(
          sampleState,
          SiteDataType.CACHE,
          browserName.Firefox,
          ['test'],
          false,
        ),
      ).toBe(false);
    });
    it('should return false if an error occurred, but not show the error notification if a non-error type is thrown (edge-case)', async () => {
      when(global.browser.browsingData.remove)
        .calledWith(expect.any(Object), expect.any(Object))
        .mockRejectedValue('error' as never);
      expect(
        await removeSiteData(
          sampleState,
          SiteDataType.CACHE,
          browserName.Firefox,
          ['test'],
          false,
        ),
      ).toBe(false);
      expect(spyLib.throwErrorNotification).not.toHaveBeenCalled();
    });

    it('should call browserDetect if one in cache is undefined', async () => {
      const spyBrowserDetect = jest.spyOn(Lib, 'detectBrowser');
      await removeSiteData(
        sampleState,
        SiteDataType.CACHE,
        undefined,
        ['test'],
        false,
      );
      expect(spyBrowserDetect).toHaveBeenCalledTimes(1);
    });

    it('should skip i18n formatting and notifications when manual is false', async () => {
      when(global.browser.browsingData.remove)
        .calledWith(expect.any(Object), expect.any(Object))
        .mockResolvedValue(undefined as never);
      global.browser.i18n.getMessage.mockClear();
      spyLib.showNotification.mockClear();
      await removeSiteData(
        sampleState,
        SiteDataType.CACHE,
        browserName.Firefox,
        ['example.com', 'test.com'],
        false,
        false,
      );
      expect(global.browser.i18n.getMessage).not.toHaveBeenCalled();
      expect(spyLib.showNotification).not.toHaveBeenCalled();
    });

    it('should show notification when manual is true and manual notifications are enabled', async () => {
      jest.useFakeTimers();
      try {
        when(global.browser.browsingData.remove)
          .calledWith(expect.any(Object), expect.any(Object))
          .mockResolvedValue(undefined as never);
        global.browser.i18n.getMessage.mockClear();
        spyLib.showNotification.mockClear();
        await removeSiteData(
          sampleState,
          SiteDataType.CACHE,
          browserName.Firefox,
          ['example.com'],
          false,
          true,
        );
        expect(global.browser.i18n.getMessage).toHaveBeenCalledWith(
          'activityLogSiteDataDomainsText',
          [expect.any(String), 'example.com'],
        );
        expect(spyLib.showNotification).toHaveBeenCalledTimes(1);
      } finally {
        jest.clearAllTimers();
        jest.useRealTimers();
      }
    });
  });

  describe('returnContainersOfOpenTabDomains()', () => {
    beforeEach(() => {
      when(global.browser.tabs.query)
        .calledWith(expect.any(Object))
        .mockResolvedValue([
          {
            cookieStoreId: 'firefox-default',
            url: 'https://google.com/search',
          },
          {
            cookieStoreId: 'firefox-default',
            url: 'http://facebook.com/search',
          },
          {
            cookieStoreId: 'firefox-default',
            url: 'http://sub.domain.com',
          },
          {
            cookieStoreId: 'firefox-default',
            url: 'moz-extension://test/settings/settings.html',
          },
          {
            cookieStoreId: 'firefox-container-1',
            url: 'https://sub.domain.com',
          },
          {
            cookieStoreId: 'firefox-container-1',
            discarded: true,
            url: 'https://discarded.net',
          },
          {
            // Chrome Query doesn't have cookieStoreId
            url: 'https://chrome.link',
          },
          {
            // Chrome Query doesn't have cookieStoreId
            incognito: true,
            url: 'https://incognitochrome.link',
          },
        ] as never);
    });

    it('should count sites open in popup and app windows', async () => {
      const windows = {
        app: 'https://webapp.com',
        normal: 'https://site.com',
        popup: 'https://login.com',
      };
      when(global.browser.tabs.query)
        .calledWith(expect.any(Object))
        .mockImplementation((async ({ windowType }: { windowType?: string }) =>
          Object.entries(windows)
            .filter(([type]) => !windowType || type === windowType)
            .map(([, url]) => ({
              cookieStoreId: 'firefox-default',
              url,
            }))) as never);
      expect(await returnContainersOfOpenTabDomains(false, false)).toEqual({
        'firefox-default': ['webapp.com', 'site.com', 'login.com'],
      });
    });

    it('should return empty object if ignoreOpenTabs is true and cleanDiscardedTabs is false', () => {
      return returnContainersOfOpenTabDomains(true, false).then((results) => {
        expect(Object.keys(results).length).toEqual(0);
        return Promise.resolve();
      });
    });

    it('sort tab query result accordingly, cleanDiscardedTabs is false', () => {
      return returnContainersOfOpenTabDomains(false, false).then((results) => {
        expect(Object.keys(results).length).toBe(4);

        expect(results['firefox-default']).toHaveLength(3);
        expect(results['firefox-default']).toEqual([
          'google.com',
          'facebook.com',
          'domain.com',
        ]);
        expect(results['firefox-container-1']).toHaveLength(2);
        expect(results['firefox-container-1']).toEqual([
          'domain.com',
          'discarded.net',
        ]);

        // Chrome Regular cookieStore.
        expect(results['0']).toHaveLength(1);
        expect(results['0']).toEqual(['chrome.link']);

        // Chrome Incognito cookieStore.
        expect(results['1']).toHaveLength(1);
        expect(results['1']).toEqual(['incognitochrome.link']);
        return Promise.resolve();
      });
    });

    it('should not have discarded.net in firefox-container-1/Personal when cleanDiscardedTabs is true', () => {
      return returnContainersOfOpenTabDomains(false, true).then((results) => {
        expect(
          results['firefox-container-1'] &&
            results['firefox-container-1'].includes('discarded.net'),
        ).toBe(false);
        return Promise.resolve();
      });
    });
  });
});
