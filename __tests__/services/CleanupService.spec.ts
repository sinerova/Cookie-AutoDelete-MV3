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

import * as Lib from '../../src/services/Libs';

// This dynamically generates the spies for all functions in Libs
const spyLib: JestSpyObject = global.generateSpies(Lib);

import * as CleanupService from '../../src/services/CleanupService';
import { CADCOOKIENAME } from '../../src/services/Libs';
import {
  getVisitedSites,
  restoreVisitedSites,
} from '../../src/services/VisitedSites';
import {
  ListType,
  ReasonClean,
  ReasonKeep,
  SettingID,
  SiteDataType,
  browserName,
} from '../../src/typings/Enums';
import { sampleTab as exampleTab } from './fixtures';

const sampleTab = { ...exampleTab, url: 'https://example.com' };
const spyCleanupService: JestSpyObject = global.generateSpies(CleanupService);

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
    it('should not count a cookie that was already gone', async () => {
      when(global.browser.cookies.remove)
        .calledWith(expect.any(Object))
        .mockResolvedValueOnce(null as never);
      const removed = await cleanCookies(initialState, removeCookies);
      expect(removed).toEqual(removeCookies.slice(1));
      expect(spyLib.throwErrorNotification).not.toHaveBeenCalled();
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

      it('should keep the site data of an open tab when a rule keeps an embedded cookie of its site', async () => {
        when(global.browser.cookies.getAll)
          .calledWith(expect.objectContaining({ storeId: 'firefox-default' }))
          .mockResolvedValue([
            {
              ...mockCookie,
              domain: 'facebook.com',
              partitionKey: { topLevelSite: 'https://closed.com' },
            },
          ] as never);
        await cleanCookiesOperation(
          {
            ...firefoxState,
            lists: {
              default: [
                {
                  cleanSiteData: [SiteDataType.CACHE],
                  expression: 'facebook.com',
                  listType: ListType.WHITE,
                  storeId: 'default',
                },
              ],
            },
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
        expect(global.browser.cookies.remove).not.toHaveBeenCalled();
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
    it('should leave out IndexedDB in a private window of Firefox, which skips it', async () => {
      await clearSiteDataForThisDomain(
        { ...initialState, cache: { browserDetect: browserName.Firefox } },
        'All',
        'example.com',
        { ...sampleTab, cookieStoreId: 'firefox-private', incognito: true },
      );
      const { calls } = global.browser.browsingData.remove.mock;
      expect(calls.map(([, types]: [object, object]) => types)).toEqual([
        { cache: true },
        { localStorage: true },
        { serviceWorkers: true },
      ]);
    });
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
    const { CACHE, LOCALSTORAGE } = SiteDataType;
    const cleans = (expression: Expression, ...types: SiteDataType[]) => ({
      ...expression,
      cleanSiteData: types,
    });
    const grey = restartListCleanTest; // cleans IndexedDB only
    const white = whiteListAllExceptTwitter; // cleans nothing

    const filter = (
      reason: ReasonClean | ReasonKeep,
      siteData: SiteDataType,
      expression?: Expression,
      hostname = 'test.com',
      debug = false,
    ) =>
      filterSiteData(
        {
          cleanCookie: true,
          cookie: { ...mockCookie, hostname },
          expression,
          reason,
        },
        siteData,
        debug,
      );

    it.each<[ReasonClean | ReasonKeep, boolean]>([
      [ReasonClean.NoMatchedExpression, true],
      [ReasonClean.ExpiredCookie, true],
      [ReasonClean.ExpiredCookieRestart, true],
      [ReasonClean.CADSiteDataCookie, true],
      [ReasonClean.CADSiteDataCookieRestart, true],
      [ReasonClean.MatchedExpressionButNoCookieName, false],
    ])('without an expression, %s gives %s', (reason, expected) => {
      expect(filter(reason, CACHE)).toBe(expected);
    });

    it.each<
      [string, ReasonClean | ReasonKeep, SiteDataType, Expression, boolean]
    >([
      [
        'a type the expression keeps',
        ReasonKeep.MatchedExpression,
        LOCALSTORAGE,
        whiteListYoutube,
        false,
      ],
      [
        'a type the expression cleans',
        ReasonKeep.MatchedExpression,
        LOCALSTORAGE,
        cleans(whiteListYoutube, LOCALSTORAGE),
        true,
      ],
      [
        'a type the expression cleans, in an open tab',
        ReasonKeep.OpenTabs,
        LOCALSTORAGE,
        cleans(whiteListYoutube, LOCALSTORAGE),
        false,
      ],
      [
        'a type a grey expression keeps',
        ReasonKeep.MatchedExpression,
        LOCALSTORAGE,
        grey,
        false,
      ],
      [
        'a type a grey expression cleans',
        ReasonKeep.MatchedExpression,
        LOCALSTORAGE,
        cleans(grey, LOCALSTORAGE),
        true,
      ],
      [
        'a type a grey expression keeps, at a restart',
        ReasonClean.StartupCleanupAndGreyList,
        LOCALSTORAGE,
        grey,
        true,
      ],
      [
        'a visited grey site, at a restart',
        ReasonClean.CADSiteDataCookieRestart,
        CACHE,
        grey,
        true,
      ],
      [
        'a visited white site, at a restart',
        ReasonClean.CADSiteDataCookieRestart,
        LOCALSTORAGE,
        white,
        false,
      ],
      [
        'a visited white site that cleans the type, at a restart',
        ReasonClean.CADSiteDataCookieRestart,
        LOCALSTORAGE,
        cleans(white, LOCALSTORAGE),
        true,
      ],
      [
        'an expired cookie of a grey site, at a restart',
        ReasonClean.ExpiredCookieRestart,
        LOCALSTORAGE,
        cleans(grey, LOCALSTORAGE),
        true,
      ],
      [
        'an expired cookie of a grey site that cleans the type',
        ReasonClean.ExpiredCookie,
        LOCALSTORAGE,
        cleans(grey, LOCALSTORAGE),
        true,
      ],
      [
        'an expired cookie of a grey site that keeps the type',
        ReasonClean.ExpiredCookie,
        LOCALSTORAGE,
        grey,
        false,
      ],
      [
        'an expired cookie of a white site',
        ReasonClean.ExpiredCookie,
        LOCALSTORAGE,
        white,
        false,
      ],
    ])('%s (%s, %s)', (_, reason, siteData, expression, expected) => {
      expect(filter(reason, siteData, expression)).toBe(expected);
    });

    it('should return false for a blank cookie hostname', () => {
      expect(
        filter(ReasonClean.NoMatchedExpression, CACHE, undefined, ''),
      ).toBe(false);
    });

    it('should log without the cookie value, and only in debug mode', () => {
      const reason = ReasonClean.NoMatchedExpression;
      filter(reason, CACHE);
      expect(spyLib.cadLog).not.toHaveBeenCalled();
      filter(reason, CACHE, undefined, 'test.com', true);
      expect(
        spyLib.cadLog.mock.calls[0][0].x.CleanReasonObject.cookie.value,
      ).toEqual('***');
    });
  });

  describe('isSafeToClean()', () => {
    const cleanupProperties: CleanupPropertiesInternal = {
      greyCleanup: false,
      ignoreOpenTabs: false,
      openTabDomains: { 'firefox-default': ['example.com', 'mozilla.org'] },
    };
    const restart = { greyCleanup: true };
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
    const check = (
      hostname: string,
      cookie: Partial<CookiePropertiesCleanup> = {},
      properties: Partial<CleanupPropertiesInternal> = {},
      state: State = sampleState,
    ) =>
      isSafeToClean(
        state,
        {
          ...mockCookie,
          hostname,
          mainDomain: Lib.extractMainDomain(hostname),
          ...cookie,
        },
        { ...cleanupProperties, ...properties },
      );
    const inContainer = { storeId: 'firefox-container-1' };
    const visited = { name: CADCOOKIENAME };

    const cases: [
      string,
      string,
      ReasonClean | ReasonKeep,
      Partial<CookiePropertiesCleanup>?,
      Partial<CleanupPropertiesInternal>?,
    ][] = [
      ['an unlisted site', 'yahoo.com', ReasonClean.NoMatchedExpression],
      ['a white site', 'youtube.com', ReasonKeep.MatchedExpression],
      [
        'a subdomain the expression does not cover',
        'sub.youtube.com',
        ReasonClean.NoMatchedExpression,
      ],
      ['a grey site', 'google.com', ReasonKeep.MatchedExpression],
      [
        'a site that is only listed in another container',
        'google.com',
        ReasonClean.NoMatchedExpression,
        inContainer,
      ],
      ['an open site', 'example.com', ReasonKeep.OpenTabs],
      ['a subdomain of an open site', 'sub.example.com', ReasonKeep.OpenTabs],
      [
        'an open site while open tabs are ignored',
        'sub.example.com',
        ReasonClean.NoMatchedExpression,
        {},
        { ignoreOpenTabs: true, openTabDomains: {} },
      ],
      [
        'a grey site at a restart',
        'facebook.com',
        ReasonClean.StartupCleanupAndGreyList,
        inContainer,
        restart,
      ],
      [
        'an unlisted site at a restart',
        'nomatch.com',
        ReasonClean.StartupNoMatchedExpression,
        {},
        restart,
      ],
      [
        'a cookie name to keep',
        'examplewithcookiename.com',
        ReasonKeep.MatchedExpression,
        { name: 'in-cookie-names' },
      ],
      [
        'a cookie name not to keep',
        'examplewithcookiename.com',
        ReasonClean.MatchedExpressionButNoCookieName,
        { name: 'not-in-cookie-names' },
      ],
      [
        'any cookie name while all cookies are kept',
        'example-with-cookie-name-clean-all-cookies-true.com',
        ReasonKeep.MatchedExpression,
        { name: 'not-in-cookie-names' },
      ],
      [
        'a cookie name to keep on a grey site at a restart',
        'examplewithcookiename.com',
        ReasonKeep.MatchedExpression,
        { ...inContainer, name: 'in-cookie-names' },
        restart,
      ],
      [
        'a cookie name not to keep on a grey site at a restart',
        'examplewithcookiename.com',
        ReasonClean.StartupCleanupAndGreyList,
        { ...inContainer, name: 'not-in-cookie-names' },
        restart,
      ],
      [
        'a visited white site that cleans site data',
        'youtube.com',
        ReasonClean.CADSiteDataCookie,
        visited,
      ],
      [
        'a visited grey site at a restart',
        'google.com',
        ReasonClean.CADSiteDataCookieRestart,
        visited,
        restart,
      ],
      [
        'a visited grey site that cleans site data',
        'restart.clean',
        ReasonClean.CADSiteDataCookie,
        visited,
      ],
      [
        'a visited grey site without a list of site data',
        'restart.clean.all',
        ReasonKeep.MatchedExpression,
        visited,
      ],
      [
        'a visited grey site that keeps all site data',
        'another.restart.clean.all',
        ReasonKeep.MatchedExpression,
        visited,
      ],
      [
        'an embedded cookie whose page is open',
        'pay.com',
        ReasonKeep.OpenTabs,
        { partitionKey: { topLevelSite: 'https://example.com' } },
      ],
      [
        'an embedded cookie whose page is closed',
        'example.com',
        ReasonClean.NoMatchedExpression,
        { partitionKey: { topLevelSite: 'https://closed.com' } },
      ],
    ];
    it.each(
      cases.map(
        ([name, hostname, reason, cookie = {}, properties = {}]) =>
          [name, hostname, reason, cookie, properties] as const,
      ),
    )('%s (%s): %s', (_, hostname, reason, cookie, properties) => {
      const result = check(hostname, cookie, properties);
      expect(result.reason).toBe(reason);
      expect(result.cleanCookie).toBe(
        Object.values<string>(ReasonClean).includes(reason),
      );
    });

    it.each([
      ['yahoo.com', false, ReasonClean.ExpiredCookie],
      ['youtube.com', false, ReasonClean.ExpiredCookie],
      ['youtube.com', true, ReasonClean.ExpiredCookieRestart],
    ])(
      'should clean an expired cookie of %s (restart: %s)',
      (hostname, greyCleanup, reason) => {
        const result = check(
          hostname,
          { expirationDate: 12345, session: false },
          { greyCleanup },
          expiredState,
        );
        expect(result.reason).toBe(reason);
        expect(result.cleanCookie).toBe(true);
        expect(result.expression).toBe(
          hostname === 'youtube.com' ? whiteListYoutube : undefined,
        );
      },
    );

    it('should not take a session cookie for an expired one', () => {
      expect(check('sub.google.com', {}, {}, expiredState)).toMatchObject({
        cleanCookie: false,
        reason: ReasonKeep.MatchedExpression,
      });
    });

    it('should log the reason without the cookie value, and only in debug mode', () => {
      check('yahoo.com');
      expect(spyLib.cadLog).not.toHaveBeenCalled();
      check(
        'yahoo.com',
        {},
        {},
        {
          ...sampleState,
          settings: {
            ...sampleState.settings,
            [SettingID.DEBUG_MODE]: { name: SettingID.DEBUG_MODE, value: true },
          },
        },
      );
      expect(spyLib.cadLog.mock.calls[0][0]).toMatchObject({
        msg: expect.stringContaining(ReasonClean.NoMatchedExpression),
        x: { cookie: { value: '***' } },
      });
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

    it('should return empty object if ignoreOpenTabs is true and cleanDiscardedTabs is false', async () => {
      expect(await returnContainersOfOpenTabDomains(true, false)).toEqual({});
    });

    it('should group the open sites by cookie store', async () => {
      expect(await returnContainersOfOpenTabDomains(false, false)).toEqual({
        '0': ['chrome.link'],
        '1': ['incognitochrome.link'],
        'firefox-container-1': ['domain.com', 'discarded.net'],
        'firefox-default': ['google.com', 'facebook.com', 'domain.com'],
      });
    });

    it('should leave out discarded tabs when cleanDiscardedTabs is true', async () => {
      const results = await returnContainersOfOpenTabDomains(false, true);
      expect(results['firefox-container-1']).toEqual(['domain.com']);
    });
  });
});
