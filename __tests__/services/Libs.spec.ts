/**
 * Copyright (c) 2020-2022 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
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

import { resetAllWhenMocks, when } from 'jest-when';
import { initialState } from '../../src/redux/State';
import {
  detectBrowser,
  cadLog,
  clearFirstPartyIsolateCache,
  createPartialTabInfo,
  extractMainDomain,
  getAllCookiesForDomain,
  getContainerExpressionDefault,
  getHostname,
  getMatchedExpressions,
  getSearchResults,
  getStoreId,
  globExpressionToRegExp,
  isAnIP,
  isAWebpage,
  isChrome,
  isFirefox,
  isFirefoxAndroid,
  isFirefoxNotAndroid,
  isFirstPartyIsolate,
  localFileToRegex,
  matchIPInExpression,
  parseCookieStoreId,
  prepareCleanupDomains,
  prepareCookieDomain,
  returnMatchedExpressionObject,
  returnOptionalCookieAPIAttributes,
  showNotification,
  sleep,
  throwErrorNotification,
  trimDot,
  validateExpressionDomain,
} from '../../src/services/Libs';
import * as Libs from '../../src/services/Libs';

import ipaddr from 'ipaddr.js';
import {
  ListType,
  SettingID,
  SiteDataType,
  browserName,
} from '../../src/typings/Enums';

const mockCookie = {
  domain: 'domain.com',
  hostOnly: true,
  httpOnly: true,
  name: 'blah',
  path: '/',
  sameSite: 'no_restriction',
  secure: true,
  session: true,
  storeId: 'default',
  value: 'test value',
} as browser.cookies.Cookie;

describe('Library Functions', () => {
  describe('cadLog()', () => {
    beforeAll(() => {
      when(global.browser.runtime.getManifest)
        .calledWith()
        .mockReturnValue({ version: '0.12.34' });
    });

    const origDebug = console.debug; // eslint-disable-line no-console
    const origError = console.error; // eslint-disable-line no-console
    const origInfo = console.info; // eslint-disable-line no-console
    const origLog = console.log; // eslint-disable-line no-console
    const origWarn = console.warn; // eslint-disable-line no-console

    afterEach(() => {
      console.debug = origDebug; // eslint-disable-line no-console
      console.error = origError; // eslint-disable-line no-console
      console.info = origInfo; // eslint-disable-line no-console
      console.log = origLog; // eslint-disable-line no-console
      console.warn = origWarn; // eslint-disable-line no-console
    });

    const consoleOutput = [] as { type: string; msg: string }[];
    const mockedDebug = (msg: string) =>
      consoleOutput.push({ type: 'debug', msg });
    const mockedError = (msg: string) =>
      consoleOutput.push({ type: 'error', msg });
    const mockedInfo = (msg: string) =>
      consoleOutput.push({ type: 'info', msg });
    const mockedLog = (msg: string) => consoleOutput.push({ type: 'log', msg });
    const mockedWarn = (msg: string) =>
      consoleOutput.push({ type: 'warn', msg });

    beforeEach(() => {
      console.debug = mockedDebug; // eslint-disable-line no-console
      console.error = mockedError; // eslint-disable-line no-console
      console.info = mockedInfo; // eslint-disable-line no-console
      console.log = mockedLog; // eslint-disable-line no-console
      console.warn = mockedWarn; // eslint-disable-line no-console
      consoleOutput.length = 0;
    });

    it('should do nothing if output=false', () => {
      expect.assertions(1);
      cadLog({ msg: 'nothing' }, false);
      expect(consoleOutput.length).toBe(0);
    });

    it('should output to debug when no type is given', () => {
      expect.assertions(1);
      cadLog({ msg: 'noType' }, true);
      expect(consoleOutput).toEqual([
        { type: 'debug', msg: 'CAD_0.12.34 - debug - noType\n' },
      ]);
    });
    it('should output to debug when type is debug', () => {
      expect.assertions(1);
      cadLog({ type: 'debug', msg: 'debugType' }, true);
      expect(consoleOutput).toEqual([
        { type: 'debug', msg: 'CAD_0.12.34 - debug - debugType\n' },
      ]);
    });
    it('should output to error when type is error', () => {
      expect.assertions(1);
      cadLog({ type: 'error', msg: 'errorType' }, true);
      expect(consoleOutput).toEqual([
        { type: 'error', msg: 'CAD_0.12.34 - error - errorType\n' },
      ]);
    });
    it('should output to info when type is info', () => {
      expect.assertions(1);
      cadLog({ type: 'info', msg: 'infoType' }, true);
      expect(consoleOutput).toEqual([
        { type: 'info', msg: 'CAD_0.12.34 - info - infoType\n' },
      ]);
    });
    it('should output to log when type is log', () => {
      expect.assertions(1);
      cadLog({ type: 'log', msg: 'logType' }, true);
      expect(consoleOutput).toEqual([
        { type: 'log', msg: 'CAD_0.12.34 - log - logType\n' },
      ]);
    });
    it('should output to warn when type is warn', () => {
      expect.assertions(1);
      cadLog({ type: 'warn', msg: 'warnType' }, true);
      expect(consoleOutput).toEqual([
        { type: 'warn', msg: 'CAD_0.12.34 - warn - warnType\n' },
      ]);
    });
    it('should default back to debug type when invalid type is given', () => {
      expect.assertions(1);
      cadLog({ type: 'invalid', msg: 'invalidType' }, true);
      expect(consoleOutput).toEqual([
        {
          type: 'error',
          msg: 'CAD_0.12.34 - Invalid Console Output Type given [ invalid ].  Using [debug] instead.',
        },
        { type: 'debug', msg: 'CAD_0.12.34 - debug - invalidType\n' },
      ]);
    });

    it('should attempt to parse function as string for display', () => {
      expect.assertions(1);
      cadLog({ msg: 'objectFunction', x: RegExp.toString }, true);
      expect(consoleOutput).toEqual([
        {
          type: 'warn',
          msg: 'CAD_0.12.34 - Received unexpected typeof [ function ].  Attempting to display it...',
        },
        {
          type: 'debug',
          msg: 'CAD_0.12.34 - debug - objectFunction\nfunction toString() { [native code] }',
        },
      ]);
    });

    it('should parse object for display', () => {
      expect.assertions(1);
      cadLog({ msg: 'objectString', x: { a: 'abc' } }, true);
      expect(consoleOutput).toEqual([
        {
          type: 'debug',
          msg: 'CAD_0.12.34 - debug - objectString\n{\n  "a": "abc"\n}',
        },
      ]);
    });

    it('should show the message of an error', () => {
      cadLog({ type: 'error', msg: 'failed', x: [new Error('why')] }, true);
      expect(consoleOutput).toEqual([
        {
          type: 'error',
          msg: 'CAD_0.12.34 - error - failed\n[\n  "Error: why"\n]',
        },
      ]);
    });

    it('should parse number as string.', () => {
      expect.assertions(1);
      cadLog({ msg: 'numberString', x: 123 }, true);
      expect(consoleOutput).toEqual([
        { type: 'debug', msg: 'CAD_0.12.34 - debug - numberString\n123' },
      ]);
    });

    it('should parse boolean as string.', () => {
      expect.assertions(1);
      cadLog({ msg: 'booleanString', x: true }, true);
      expect(consoleOutput).toEqual([
        { type: 'debug', msg: 'CAD_0.12.34 - debug - booleanString\ntrue' },
      ]);
    });

    it('should parse string as string.', () => {
      expect.assertions(1);
      cadLog({ msg: 'stringString', x: 'test' }, true);
      expect(consoleOutput).toEqual([
        { type: 'debug', msg: 'CAD_0.12.34 - debug - stringString\ntest' },
      ]);
    });

    it('should parse undefined as empty string.', () => {
      expect.assertions(1);
      cadLog({ msg: 'undefinedString', x: undefined }, true);
      expect(consoleOutput).toEqual([
        { type: 'debug', msg: 'CAD_0.12.34 - debug - undefinedString\n' },
      ]);
    });

    it('should not output to console on empty input object (no message), even if output=true', () => {
      expect.assertions(1);
      cadLog({}, true);
      expect(consoleOutput.length).toEqual(0);
    });
  });

  describe('createPartialTabInfo()', () => {
    const testTab: Partial<browser.tabs.Tab> = {
      active: true,
      cookieStoreId: 'firefox-default',
      discarded: false,
      height: 123,
      hidden: false,
      highlighted: false,
      id: 1,
      incognito: false,
      index: 0,
      pinned: false,
      status: 'complete',
      title: 'TabTitle',
      url: 'https://test.cad',
      width: 321,
      windowId: 1,
    };
    it('should keep only the fields relevant to debugging', () => {
      expect(createPartialTabInfo(testTab)).toEqual({
        cookieStoreId: 'firefox-default',
        discarded: false,
        id: 1,
        incognito: false,
        status: 'complete',
        url: 'https://test.cad',
        windowId: 1,
      });
    });
  });

  describe('extractMainDomain()', () => {
    it('should return itself from file:///home/user/file.html', () => {
      expect(extractMainDomain('file:///home/user/file.html')).toEqual(
        'file:///home/user/file.html',
      );
    });

    it('should return workplace.com from work-12345678.workplace.com', () => {
      expect(extractMainDomain('work-12345678.workplace.com')).toEqual(
        'workplace.com',
      );
    });

    it('should return domain.com from domain.com', () => {
      expect(extractMainDomain('domain.com')).toEqual('domain.com');
    });

    it('should return domain.com from sub.domain.com', () => {
      expect(extractMainDomain('sub.domain.com')).toEqual('domain.com');
    });

    it('should return example.co.uk from sub.example.co.uk', () => {
      expect(extractMainDomain('sub.example.co.uk')).toEqual('example.co.uk');
    });

    it('should return example.co.uk. from sub.example.com.uk.', () => {
      expect(extractMainDomain('sub.example.co.uk.')).toEqual('example.co.uk.');
    });

    it('should return example.com.br from sub.example.com.br', () => {
      expect(extractMainDomain('sub.example.com.br')).toEqual('example.com.br');
    });

    it('should return the ip address from an ip address', () => {
      expect(extractMainDomain('127.0.0.1')).toEqual('127.0.0.1');
    });

    it('should return the srv-test01 from an srv-test01', () => {
      expect(extractMainDomain('srv-test01')).toEqual('srv-test01');
    });

    it('should return the test.i2p from an test.i2p', () => {
      expect(extractMainDomain('test.i2p')).toEqual('test.i2p');
    });

    it('should return domain.com. from .domain.com.', () => {
      expect(extractMainDomain('.domain.com.')).toEqual('domain.com.');
    });

    it('should return domain.com from .domain.com', () => {
      expect(extractMainDomain('.domain.com')).toEqual('domain.com');
    });

    it('should return local from local', () => {
      expect(extractMainDomain('local')).toEqual('local');
    });

    it('should return nothing on empty string', () => {
      expect(extractMainDomain('')).toEqual('');
    });

    it('should return main domain for 2-letter domains under gTLDs (e.g. qq.com, vk.com, hp.com)', () => {
      expect(extractMainDomain('mail.qq.com')).toEqual('qq.com');
      expect(extractMainDomain('sub.vk.com')).toEqual('vk.com');
      expect(extractMainDomain('support.hp.com')).toEqual('hp.com');
    });

    it.each([
      ['mail.ya.ru', 'ya.ru'],
      ['api.id.me', 'id.me'],
      ['dev.hs.fi', 'hs.fi'],
      ['a.example.ne.jp', 'example.ne.jp'],
      ['a.example.me.uk', 'example.me.uk'],
      ['a.example.mi.it', 'example.mi.it'],
      ['a.example.co.ck', 'example.co.ck'],
    ])(
      'should tell a two-letter site from a country suffix (%p)',
      (input, expected) => {
        expect(extractMainDomain(input)).toEqual(expected);
      },
    );

    it.each([
      ['sub.example.com..', 'example.com.'],
      ['..sub.example.co.uk..', 'example.co.uk.'],
      ['..domain.com', 'domain.com'],
      ['.', '.'],
      ['...', '.'],
      ['.local.', 'local.'],
      ['a.b.example.co.uk', 'example.co.uk'],
      ['example.co.uk', 'example.co.uk'],
      ['.co.uk', 'co.uk'],
      ['sub.example.school.nz', 'example.school.nz'],
      ['sub.example.notinsld.uk', 'notinsld.uk'],
      ['a..com', '.com'],
      ['a..co.uk', '.co.uk'],
    ])('should extract %p as %p (edge-case parity)', (input, expected) => {
      expect(extractMainDomain(input)).toEqual(expected);
    });
  });

  describe('getAllCookiesForDomain()', () => {
    beforeEach(() => {
      clearFirstPartyIsolateCache();
    });
    beforeAll(() => {
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: expect.any(String),
          partitionKey: {},
          storeId: 'firefox-default',
        })
        .mockResolvedValue([] as never);
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: expect.any(String),
          firstPartyDomain: expect.any(String),
          partitionKey: {},
          storeId: 'firefox-default',
        })
        .mockResolvedValue([] as never);
      when(global.browser.cookies.getAll)
        .calledWith({ partitionKey: {}, storeId: 'firefox-default' })
        .mockResolvedValue([
          testCookie,
          { ...testCookie, domain: '', path: '/test/' },
        ] as never);
      when(global.browser.cookies.getAll)
        .calledWith({
          storeId: 'firefox-default',
          firstPartyDomain: undefined,
          partitionKey: {},
        })
        .mockResolvedValue([
          testCookie,
          { ...testCookie, domain: '', path: '/test/' },
        ] as never);
      when(global.browser.cookies.getAll)
        .calledWith({ domain: '' })
        .mockResolvedValue([] as never);
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: 'domain.com',
          partitionKey: {},
          storeId: 'firefox-default',
        })
        .mockResolvedValue([testCookie] as never);
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: '10.1.1.1',
          firstPartyDomain: '10.1.1.1',
          partitionKey: {},
          storeId: 'firefox-default',
        })
        .mockResolvedValue([testCookie] as never);
    });

    const testCookie = {
      domain: 'domain.com',
      hostOnly: true,
      httpOnly: true,
      name: 'blah',
      path: '/',
      sameSite: 'no_restriction',
      secure: true,
      session: true,
      storeId: 'firefox-default',
      value: 'test value',
    } as browser.cookies.Cookie;

    const sampleTab: browser.tabs.Tab = {
      active: true,
      cookieStoreId: 'firefox-default',
      discarded: false,
      hidden: false,
      highlighted: false,
      incognito: false,
      index: 0,
      isArticle: false,
      isInReaderMode: false,
      lastAccessed: 12345678,
      pinned: false,
      url: 'https://www.example.com',
      windowId: 1,
    };

    const chromeState: State = {
      ...initialState,
      cache: {
        browserDetect: browserName.Chrome,
      },
    };

    const firefoxState: State = {
      ...initialState,
      cache: {
        browserDetect: browserName.Firefox,
      },
    };

    it('should do nothing if url is an internal page', async () => {
      const result = await getAllCookiesForDomain(chromeState, {
        ...sampleTab,
        url: 'about:home',
      });
      const result2 = await getAllCookiesForDomain(chromeState, {
        ...sampleTab,
        url: 'chrome:newtab',
      });
      expect(result).toBeUndefined();
      expect(result2).toBeUndefined();
    });

    it('should do nothing if url is empty string', async () => {
      const result = await getAllCookiesForDomain(chromeState, {
        ...sampleTab,
        url: '',
      });
      expect(result).toBeUndefined();
    });

    it('should do nothing if url is undefined', async () => {
      const result = await getAllCookiesForDomain(chromeState, {
        ...sampleTab,
        url: undefined,
      });
      expect(result).toBeUndefined();
    });

    it('should do nothing if url is not valid', async () => {
      const result = await getAllCookiesForDomain(firefoxState, {
        ...sampleTab,
        url: 'bad',
      });
      expect(result).toBeUndefined();
    });

    // Test in Chrome, though both FF and Chrome should return same thing.
    it('should work on local files', async () => {
      const result = await getAllCookiesForDomain(chromeState, {
        ...sampleTab,
        url: 'file:///test/file.html',
      });
      expect(result).toStrictEqual(
        expect.arrayContaining([{ ...testCookie, domain: '', path: '/test/' }]),
      );
    });

    it('should fetch additional FPI Cookies (use_site enabled) as needed', async () => {
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: '',
        })
        .mockRejectedValueOnce(new Error('firstPartyDomain') as never);
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: 'domain.com',
          firstPartyDomain: 'domain.com',
          partitionKey: {},
          storeId: 'firefox-default',
        })
        .mockResolvedValue([{ ...testCookie, name: 'old FPI' }] as never);
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: 'domain.com',
          firstPartyDomain: '(https,domain.com)',
          partitionKey: {},
          storeId: 'firefox-default',
        })
        .mockResolvedValue([{ ...testCookie, name: 'FPI_use_case' }] as never);
      const result = await getAllCookiesForDomain(firefoxState, {
        ...sampleTab,
        url: 'https://domain.com',
      });
      expect(result).toStrictEqual([
        { ...testCookie, name: 'old FPI' },
        { ...testCookie, name: 'FPI_use_case' },
      ]);
    });
    it('should fetch additional FPI Cookies (use_site enabled) with a port in URL as needed', async () => {
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: '',
        })
        .mockRejectedValueOnce(new Error('firstPartyDomain') as never);
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: '10.1.1.1',
          firstPartyDomain: '10.1.1.1',
          partitionKey: {},
          storeId: 'firefox-default',
        })
        .mockResolvedValue([testCookie] as never);
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: '10.1.1.1',
          firstPartyDomain: '(https,10.1.1.1)',
          partitionKey: {},
          storeId: 'firefox-default',
        })
        .mockResolvedValue([] as never);
      when(global.browser.cookies.getAll)
        .calledWith({
          domain: '10.1.1.1',
          firstPartyDomain: '(https,10.1.1.1,8080)',
          partitionKey: {},
          storeId: 'firefox-default',
        })
        .mockResolvedValue([
          { ...testCookie, name: 'FPI_usecase_port' },
        ] as never);
      const result = await getAllCookiesForDomain(firefoxState, {
        ...sampleTab,
        url: 'https://10.1.1.1:8080',
      });
      expect(result).toStrictEqual([
        testCookie,
        { ...testCookie, name: 'FPI_usecase_port' },
      ]);
    });
  });

  describe('getContainerExpressionDefault()', () => {
    const mockExpression: Expression = {
      expression: '',
      listType: ListType.WHITE,
      storeId: '',
    };
    it('should return default expression if list does not contain storeId given', () => {
      expect(
        getContainerExpressionDefault(initialState, 'default', ListType.WHITE),
      ).toEqual(mockExpression);
    });
    it('should return default expression if existing list does not contain default expression key', () => {
      expect(
        getContainerExpressionDefault(
          { ...initialState, lists: { default: [mockExpression] } },
          'default',
          ListType.WHITE,
        ),
      ).toEqual(mockExpression);
    });
    it('should return customized default expression if existing list contains default expression key', () => {
      expect(
        getContainerExpressionDefault(
          {
            ...initialState,
            lists: {
              default: [
                {
                  expression: `_Default:${ListType.WHITE}`,
                  cleanSiteData: [SiteDataType.SERVICEWORKERS],
                  listType: ListType.WHITE,
                  storeId: 'default',
                },
              ],
            },
          },
          'default',
          ListType.WHITE,
        ),
      ).toEqual(
        expect.objectContaining({
          cleanSiteData: [SiteDataType.SERVICEWORKERS],
        }),
      );
    });
    it('should return customized default expression for non-default container from default container if non-default container is missing defaults', () => {
      expect(
        getContainerExpressionDefault(
          {
            ...initialState,
            settings: {
              ...initialState.settings,
              [SettingID.CONTEXTUAL_IDENTITIES]: {
                name: SettingID.CONTEXTUAL_IDENTITIES,
                value: true,
              },
            },
            lists: {
              default: [
                {
                  expression: `_Default:${ListType.WHITE}`,
                  cleanSiteData: [SiteDataType.SERVICEWORKERS],
                  listType: ListType.WHITE,
                  storeId: 'default',
                },
              ],
            },
          },
          'firefox-container-1',
          ListType.WHITE,
        ),
      ).toEqual(
        expect.objectContaining({
          cleanSiteData: [SiteDataType.SERVICEWORKERS],
        }),
      );
    });
    it('should return default expression for non-default container if non-default and default container is missing defaults', () => {
      expect(
        getContainerExpressionDefault(
          {
            ...initialState,
            settings: {
              ...initialState.settings,
              [SettingID.CONTEXTUAL_IDENTITIES]: {
                name: SettingID.CONTEXTUAL_IDENTITIES,
                value: true,
              },
            },
          },
          'firefox-container-1',
          ListType.WHITE,
        ),
      ).toEqual(mockExpression);
    });
  });

  describe('getHostname()', () => {
    it('should return en.wikipedia.org from https://en.wikipedia.org/wiki/Cat', () => {
      expect(getHostname('https://en.wikipedia.org/wiki/Cat')).toEqual(
        'en.wikipedia.org',
      );
    });

    it('should return yahoo.com from http://yahoo.com', () => {
      expect(getHostname('http://yahoo.com')).toEqual('yahoo.com');
    });

    it('should return scotiaonline.scotiabank.com from https://www1.scotiaonline.scotiabank.com/online/authentication/authentication.bns', () => {
      expect(
        getHostname(
          'https://www1.scotiaonline.scotiabank.com/online/authentication/authentication.bns',
        ),
      ).toEqual('scotiaonline.scotiabank.com');
    });

    it('should return mint.com from https://wwws.mint.com', () => {
      expect(getHostname('https://wwws.mint.com')).toEqual('mint.com');
    });

    it('should return file:///home/user/folder from file:///home/user/folder/file.html', () => {
      expect(getHostname('file:///home/user/folder/file.html')).toEqual(
        'file:///home/user/folder',
      );
    });

    it('should return file:///C: from file:///C:/test.html', () => {
      expect(getHostname('file:///C:/test.html')).toEqual('file:///C:');
    });

    it('should return an empty string from empty URLs', () => {
      expect(getHostname('')).toEqual('');
    });

    it('should return an empty string from invalid URLs', () => {
      expect(getHostname('test')).toEqual('');
    });

    it('should not strip www from registrable 2-label domains like www.com', () => {
      expect(getHostname('https://www.com')).toEqual('www.com');
      expect(getHostname('https://www2.org')).toEqual('www2.org');
    });

    it.each([
      // Plain lowercase ASCII
      ['https://example.com?a=1', 'example.com'],
      ['https://example.com#section', 'example.com'],
      ['https://medium.com/@user/post', 'medium.com'],
      ['https://en.wikipedia.org/wiki/Category:Cats', 'en.wikipedia.org'],
      ['http://localhost/app', 'localhost'],
      ['https://123.example.com/path', '123.example.com'],
      // Everything else (uppercase, IDN/punycode, ports, credentials, IPv6, IPv4/numeric, dots, backslash)
      ['https://WWW.EXAMPLE.COM/Path', 'example.com'],
      ['https://münchen.de/path', 'xn--mnchen-3ya.de'],
      ['https://xn--mnchen-3ya.de/path', 'xn--mnchen-3ya.de'],
      ['https://example.com:8443/path', 'example.com'],
      ['https://user:pass@example.com/path', 'example.com'],
      ['https://[2001:db8::1]:8443/path', '2001:db8::1'],
      ['http://0177.0.0.1/', '127.0.0.1'],
      ['http://0x7f.1/', '127.0.0.1'],
      ['http://2130706433/', '127.0.0.1'],
      ['http://a.123/', ''],
      ['https://example.com./path', 'example.com.'],
      ['https://.example.com/path', '.example.com'],
      ['https://example..com/path', 'example..com'],
      ['https://example.com\\path', 'example.com'],
      ['https:///empty-host', 'empty-host'],
      ['https://', ''],
    ])('should parse %p to %p', (url, expected) => {
      expect(getHostname(url)).toEqual(expected);
    });
  });

  describe('getMatchedExpressions() with repeated lookups (cached patterns)', () => {
    const lists: StoreIdToExpressionList = {
      default: [
        {
          expression: '*.cached.com',
          listType: ListType.WHITE,
          storeId: 'default',
        },
        {
          expression: '/^exact-regex\\.org$/',
          listType: ListType.GREY,
          storeId: 'default',
        },
      ],
    };
    it('should give the same answers every time', () => {
      for (let i = 0; i < 3; i++) {
        expect(
          getMatchedExpressions(lists, 'default', 'a.cached.com'),
        ).toHaveLength(1);
        expect(
          getMatchedExpressions(lists, 'default', 'cached.com'),
        ).toHaveLength(1);
        expect(
          getMatchedExpressions(lists, 'default', 'other.com'),
        ).toHaveLength(0);
        expect(
          getMatchedExpressions(lists, 'default', 'exact-regex.org'),
        ).toHaveLength(1);
      }
    });
    it('should not build a RegExp again for an expression it has seen', () => {
      const ctor = jest.spyOn(global, 'RegExp');
      getMatchedExpressions(lists, 'default', 'warm-up.com');
      ctor.mockClear();
      getMatchedExpressions(lists, 'default', 'again.com');
      expect(ctor).not.toHaveBeenCalled();
      ctor.mockRestore();
    });
    it('should build each RegExp once for a list of more than 2,000 expressions', () => {
      const big: StoreIdToExpressionList = {
        default: Array.from({ length: 2500 }, (_, i) => ({
          expression: `*.site${i}.com`,
          listType: ListType.WHITE,
          storeId: 'default',
        })),
      };
      const ctor = jest.spyOn(global, 'RegExp');
      for (const host of ['a.example', 'b.example', 'c.example']) {
        expect(getMatchedExpressions(big, 'default', host)).toEqual([]);
      }
      expect(getMatchedExpressions(big, 'default', 'www.site2499.com')).toEqual(
        [big.default[2499]],
      );
      expect(ctor.mock.calls.length).toBeLessThanOrEqual(2500);
      ctor.mockRestore();
    });
  });

  describe('getMatchedExpressions()', () => {
    const defaultExpression: Expression = {
      expression: '*.expression.com',
      listType: ListType.WHITE,
      storeId: 'default',
    };
    const lists: StoreIdToExpressionList = {
      default: [
        defaultExpression,
        {
          ...defaultExpression,
          expression: '192.168.1.1',
        },
        {
          ...defaultExpression,
          expression: 'fd12:3456:789a:1::1',
        },
        {
          ...defaultExpression,
          expression: '192.168.10.0/24',
        },
        {
          ...defaultExpression,
          expression: 'fd12:3456:7890:1::/64',
        },
        {
          ...defaultExpression,
          expression: '192.168.10.256/22',
        },
      ],
    };
    it('should return empty array if lists have no storeId', () => {
      expect(getMatchedExpressions(lists, 'test')).toEqual([]);
    });
    it('should return entire storeId list if no input was given.', () => {
      expect(getMatchedExpressions(lists, 'default')).toEqual([
        ...lists['default'],
      ]);
    });
    it('should return entire storeId list if input was only whitespaces', () => {
      expect(getMatchedExpressions(lists, 'default', '  ')).toEqual([
        ...lists['default'],
      ]);
    });
    it('should not match 192.168.1.1 with 0xc0.168.1.1 as not valid IPv4 Four-Part Decimal format', () => {
      // 0xc0 = 192
      expect(getMatchedExpressions(lists, 'default', '0xc0.168.1.1')).toEqual(
        [],
      );
    });
    it('should return expressions with matching IPv4 Address', () => {
      expect(getMatchedExpressions(lists, 'default', '192.168.1.1')).toEqual([
        lists['default'][1],
      ]);
    });
    it('should return expressions with matching IPv6 Address', () => {
      expect(
        getMatchedExpressions(lists, 'default', 'fd12:3456:789a:1::1'),
      ).toEqual([lists['default'][2]]);
    });
    it('should return expressions with matching IPv4 Address with CIDR', () => {
      expect(getMatchedExpressions(lists, 'default', '192.168.10.5')).toEqual([
        lists['default'][3],
      ]);
    });
    it('should return expressions with matching IPv6 Address with CIDR', () => {
      expect(
        getMatchedExpressions(lists, 'default', 'fd12:3456:7890:1:5555::'),
      ).toEqual([lists['default'][4]]);
    });
    it('should return partial matched expressions when searching', () => {
      expect(getMatchedExpressions(lists, 'default', 'express', true)).toEqual([
        lists['default'][0],
      ]);
    });
    it('should return all matching exact, suffix, fallback, duplicate, and IP rules once in ascending order', () => {
      const mixed: StoreIdToExpressionList = {
        default: [
          {
            expression: '  sub.example.com  ',
            listType: ListType.WHITE,
            storeId: 'default',
          },
          {
            expression: '*.example.com',
            listType: ListType.WHITE,
            storeId: 'default',
          },
          {
            expression: '/abc(x/',
            listType: ListType.WHITE,
            storeId: 'default',
          },
          {
            expression: '/^sub\\..*\\.com$/',
            listType: ListType.GREY,
            storeId: 'default',
          },
          {
            expression: 'sub.example.com',
            listType: ListType.GREY,
            storeId: 'default',
          },
          {
            expression: '  *.example.com  ',
            listType: ListType.GREY,
            storeId: 'default',
          },
          {
            expression: '*.example.com',
            listType: ListType.GREY,
            storeId: 'default',
          },
          {
            expression: '192.168.1.1',
            listType: ListType.WHITE,
            storeId: 'default',
          },
          {
            expression: '::ffff:192.168.1.1',
            listType: ListType.GREY,
            storeId: 'default',
          },
          {
            expression: 'file:///C:/my\\(folder\\)',
            listType: ListType.WHITE,
            storeId: 'default',
          },
          {
            expression: '*.example.com.',
            listType: ListType.WHITE,
            storeId: 'default',
          },
        ],
      };

      expect(
        getMatchedExpressions(mixed, 'default', 'sub.example.com'),
      ).toEqual([
        mixed.default[0],
        mixed.default[1],
        mixed.default[3],
        mixed.default[4],
        mixed.default[5],
        mixed.default[6],
      ]);
      // Exact IP + IPv4-mapped IPv6 both match 192.168.1.1, deduplicated and ordered
      expect(getMatchedExpressions(mixed, 'default', '192.168.1.1')).toEqual([
        mixed.default[7],
        mixed.default[8],
      ]);
      expect(
        getMatchedExpressions(mixed, 'default', 'file:///C:/my(folder)'),
      ).toEqual([mixed.default[9]]);
      expect(getMatchedExpressions(mixed, 'default', 'a.example.com.')).toEqual(
        [mixed.default[10]],
      );
    });
    it('should hoist query RegExp compilation and cache fallback search RegExps in search mode', () => {
      const searchLists: StoreIdToExpressionList = {
        default: [
          {
            expression: '*.github.com',
            listType: ListType.WHITE,
            storeId: 'default',
          },
          {
            expression: 'example.com',
            listType: ListType.WHITE,
            storeId: 'default',
          },
          {
            expression: 'git*b.com',
            listType: ListType.WHITE,
            storeId: 'default',
          },
          {
            expression: '/^custom-[0-9]+\\.org$/',
            listType: ListType.GREY,
            storeId: 'default',
          },
          {
            expression: '/abc(x/',
            listType: ListType.GREY,
            storeId: 'default',
          },
          {
            expression: 'foo/abc(/',
            listType: ListType.GREY,
            storeId: 'default',
          },
          {
            expression: '192.168.10.0/24',
            listType: ListType.WHITE,
            storeId: 'default',
          },
          {
            expression: '192.168.1.1',
            listType: ListType.WHITE,
            storeId: 'default',
          },
          {
            expression: 'file:///C:/my\\(folder\\)',
            listType: ListType.WHITE,
            storeId: 'default',
          },
        ],
      };

      // Invalid regex rule never matches even when query is a literal substring
      expect(
        getMatchedExpressions(searchLists, 'default', 'abc', true),
      ).toEqual([searchLists.default[5]]);
      // Invalid regex query still matches literal substrings and does not throw
      expect(
        getMatchedExpressions(searchLists, 'default', '/abc(/', true),
      ).toEqual([searchLists.default[5]]);
      // Subdomain input matches *.domain rule and wildcard rule case-insensitively
      expect(
        getMatchedExpressions(searchLists, 'default', 'SUB.GITHUB.COM', true),
      ).toEqual([searchLists.default[0]]);
      expect(
        getMatchedExpressions(searchLists, 'default', 'GitHub.com', true),
      ).toEqual([searchLists.default[0], searchLists.default[2]]);
      // Glob/regex queries match expressions via hoisted query RegExp
      expect(
        getMatchedExpressions(searchLists, 'default', '*.git', true),
      ).toEqual([searchLists.default[0], searchLists.default[2]]);
      expect(
        getMatchedExpressions(searchLists, 'default', '/custom-/', true),
      ).toEqual([searchLists.default[3]]);
      // IP/CIDR matching works in search mode
      expect(
        getMatchedExpressions(searchLists, 'default', '192.168.10.5', true),
      ).toEqual([searchLists.default[6]]);
      // Escaped file:// rule matches unescaped file:// input
      expect(
        getMatchedExpressions(
          searchLists,
          'default',
          'file:///C:/my(folder)',
          true,
        ),
      ).toEqual([searchLists.default[8]]);

      // After warm-up, plain search compiles zero RegExps and glob/regex query compiles at most 1
      const ctor = jest.spyOn(global, 'RegExp');
      expect(
        getMatchedExpressions(searchLists, 'default', 'custom-42.org', true),
      ).toEqual([searchLists.default[3]]);
      expect(ctor).not.toHaveBeenCalled();

      ctor.mockClear();
      expect(
        getMatchedExpressions(searchLists, 'default', '/example\\.com/', true),
      ).toEqual([searchLists.default[1]]);
      expect(ctor).toHaveBeenCalledTimes(1);
      ctor.mockRestore();
    });
  });

  describe('getSearchResults()', () => {
    it('should return false if string is not matched', () => {
      expect(getSearchResults('*.expression.com', 'test')).toEqual(false);
    });
    it('should return true if string was partially matched', () => {
      expect(getSearchResults('*.expression.com', 'express')).toEqual(true);
    });
    it('should return true if string was exactly matched', () => {
      expect(getSearchResults('test', 'test')).toEqual(true);
    });
    it('should return false if string is invalid regex', () => {
      expect(getSearchResults('/abc(x/', 'abc')).toEqual(false);
    });
    it('should match case-insensitively', () => {
      expect(getSearchResults('*.github.com', 'GitHub')).toEqual(true);
    });
    it('should match subdomains, wildcards, regex queries, and file paths identically', () => {
      expect(getSearchResults('*.github.com', 'sub.github.com')).toEqual(true);
      expect(getSearchResults('*.github.com', 'badgithub.com')).toEqual(false);
      expect(getSearchResults('sub.example.com', '*.example')).toEqual(true);
      expect(getSearchResults('*.github.com', '/git[hub]{3}/')).toEqual(true);
      expect(getSearchResults('git*b.com', 'GitHub.com')).toEqual(true);
      expect(
        getSearchResults('file:///C:/my\\(folder\\)', 'file:///C:/my(folder)'),
      ).toEqual(true);
      expect(getSearchResults('foo/abc(/', '/abc(/')).toEqual(true);
      expect(getSearchResults('*.example.com', '/abc(/')).toEqual(false);
    });
  });

  describe('getStoreId()', () => {
    const contextualIdentitiesFalseChrome = {
      ...initialState,
      cache: {
        browserDetect: browserName.Chrome,
      },
      settings: {
        [SettingID.CONTEXTUAL_IDENTITIES]: {
          id: 7,
          name: SettingID.CONTEXTUAL_IDENTITIES,
          value: false,
        },
      },
    };
    const contextualIdentitiesFalseFF = {
      ...initialState,
      cache: {
        browserDetect: browserName.Firefox,
      },
      settings: {
        [SettingID.CONTEXTUAL_IDENTITIES]: {
          id: 7,
          name: SettingID.CONTEXTUAL_IDENTITIES,
          value: false,
        },
      },
    };
    const contextualIdentitiesTrue = {
      ...initialState,
      cache: {
        browserDetect: browserName.Firefox,
      },
      settings: {
        [SettingID.CONTEXTUAL_IDENTITIES]: {
          id: 7,
          name: SettingID.CONTEXTUAL_IDENTITIES,
          value: true,
        },
      },
    };

    // Default storeIds
    it('should return default from firefox-default', () => {
      expect(
        getStoreId(contextualIdentitiesFalseFF, 'firefox-default'),
      ).toEqual('default');
    });

    // Private storeIds
    it('should return firefox-private from Firefox and storeId firefox-private (private)', () => {
      expect(
        getStoreId(contextualIdentitiesFalseFF, 'firefox-private'),
      ).toEqual('firefox-private');
    });

    it('should return firefox-private from Firefox and storeId firefox-private (private) with containers', () => {
      expect(getStoreId(contextualIdentitiesTrue, 'firefox-private')).toEqual(
        'firefox-private',
      );
    });

    it('should return private from Chrome and storeId 1 (private)', () => {
      expect(getStoreId(contextualIdentitiesFalseChrome, '1')).toEqual(
        'private',
      );
    });

    // Containers
    it('should return firefox-container-1 from Firefox and Containers on', () => {
      expect(
        getStoreId(contextualIdentitiesTrue, 'firefox-container-1'),
      ).toEqual('firefox-container-1');
    });

    it('should return default from Firefox and storeId firefox-container-1 with Containers off', () => {
      expect(
        getStoreId(contextualIdentitiesFalseFF, 'firefox-container-1'),
      ).toEqual('default');
    });
  });

  describe('globExpressionToRegExp', () => {
    it('should match example.com for example.com', () => {
      const regExp = new RegExp(globExpressionToRegExp('example.com'));
      expect(regExp.test('example.com')).toEqual(true);
    });
    it('should not match badexample.com for example.com', () => {
      const regExp = new RegExp(globExpressionToRegExp('example.com'));
      expect(regExp.test('badexample.com')).toEqual(false);
    });
    it('should match example.com for *.example.com', () => {
      const regExp = new RegExp(globExpressionToRegExp('*.example.com'));
      expect(regExp.test('example.com')).toEqual(true);
    });
    it('should match a.example.com for *.example.com', () => {
      const regExp = new RegExp(globExpressionToRegExp('*.example.com'));
      expect(regExp.test('a.example.com')).toEqual(true);
    });
    it('should match a.b.example.com for *.example.com', () => {
      const regExp = new RegExp(globExpressionToRegExp('*.example.com'));
      expect(regExp.test('a.b.example.com')).toEqual(true);
    });
    it('should match a.b-c.example.com for *.example.com', () => {
      const regExp = new RegExp(globExpressionToRegExp('*.example.com'));
      expect(regExp.test('a.b-c.example.com')).toEqual(true);
    });
    it('should match a.b_c.example.com for *.example.com', () => {
      const regExp = new RegExp(globExpressionToRegExp('*.example.com'));
      expect(regExp.test('a.b_c.example.com')).toEqual(true);
    });
    it('should match sub-with-strage_chars.example.another.sub.example.com for *.example.com', () => {
      const regExp = new RegExp(globExpressionToRegExp('*.example.com'));
      expect(
        regExp.test('sub-with-strage_chars.example.another.sub.example.com'),
      ).toEqual(true);
    });
    it('should not match badexample.com for *.example.com', () => {
      const regExp = new RegExp(globExpressionToRegExp('*.example.com'));
      expect(regExp.test('badexample.com')).toEqual(false);
    });
    it('should not match bad.example.com.others.org for *.example.com', () => {
      const regExp = new RegExp(globExpressionToRegExp('*.example.com'));
      expect(regExp.test('bad.example.com.others.org')).toEqual(false);
    });
    it('should equal ^.*$ for just *', () => {
      const regExp = new RegExp(globExpressionToRegExp('*'));
      expect(regExp.toString()).toEqual('/^.*$/');
    });
    it('should match github.com with git*b.com', () => {
      const regExp = new RegExp(globExpressionToRegExp('git*b.com'));
      expect(regExp.test('github.com')).toEqual(true);
    });
    it('should match sub.gitlab.com with *.git*b.com', () => {
      const regExp = new RegExp(globExpressionToRegExp('*.git*b.com'));
      expect(regExp.test('sub.gitlab.com')).toEqual(true);
    });
    it('should match [2a03:4000:6:310e:216:3eff:fe53:99b3] with [*]', () => {
      const regExp = new RegExp(globExpressionToRegExp('[*]'));
      expect(regExp.test('[2a03:4000:6:310e:216:3eff:fe53:99b3]')).toEqual(
        true,
      );
    });
    it('should match [2a03:4000:6:310e:216:3eff:fe53:99b3] with itself', () => {
      const regExp = new RegExp(
        globExpressionToRegExp('[2a03:4000:6:310e:216:3eff:fe53:99b3]'),
      );
      expect(regExp.test('[2a03:4000:6:310e:216:3eff:fe53:99b3]')).toEqual(
        true,
      );
    });
    it('should match github.com with /^git[hub]{3}.com$/', () => {
      const regExp = new RegExp(globExpressionToRegExp('/^git[hub]{3}.com$/'));
      expect(regExp.test('github.com')).toEqual(true);
    });
    it('should escape all backslash properly. (should only fail on pre-3.6.0)', () => {
      expect(globExpressionToRegExp('test\\abc')).toEqual('^test\\\\abc$');
    });
    it('should parse *. only in the beginning as (^|.).  Otherwise as wildcard before dot.', () => {
      const regExp = new RegExp(globExpressionToRegExp('*.test*.com'));
      expect(regExp.test('sub.testcom.com')).toEqual(true);
      expect(regExp.test('tests.com')).toEqual(true);
      expect(regExp.test('test.com')).toEqual(true);
      expect(regExp.test('a.test.com')).toEqual(true);
    });
    it('should escape regex metacharacters in non-regex globs and file:// paths safely', () => {
      const regExp = new RegExp(globExpressionToRegExp('foo(bar).com'));
      expect(regExp.test('foo(bar).com')).toEqual(true);
      const fileExp = localFileToRegex('file:///C:/my(folder)');
      const fileRegExp = new RegExp(globExpressionToRegExp(fileExp));
      expect(fileRegExp.test('file:///C:/my(folder)')).toEqual(true);
    });
  });

  describe('isAnIP()', () => {
    it('should return false from https://work-12345678.workplace.com', () => {
      expect(isAnIP('https://work-12345678.workplace.com')).toEqual(false);
    });

    it('should return false from https://en.wikipedia.org/wiki/Cat', () => {
      expect(isAnIP('https://en.wikipedia.org/wiki/Cat')).toEqual(false);
    });

    it('should return false from http://yahoo.com', () => {
      expect(isAnIP('http://yahoo.com')).toEqual(false);
    });

    it('should return false from random', () => {
      expect(isAnIP('random')).toEqual(false);
    });

    it('should return false from extension page', () => {
      expect(isAnIP('moz-extension://test/settings/settings.html')).toEqual(
        false,
      );
    });

    it('should return true from http ip', () => {
      expect(isAnIP('http://192.168.1.1/')).toEqual(true);
    });

    it('should return true from https ip', () => {
      expect(isAnIP('https://192.168.1.1/')).toEqual(true);
    });

    it('should return true from IPv6 Address', () => {
      expect(isAnIP('https://[2607:f8b0:4006:81a:0:0:0:200e]')).toEqual(true);
    });

    it('should return true from Google DNS IPv6 Address', () => {
      expect(isAnIP('https://[2001:4860:4860::8888]')).toEqual(true);
    });

    it('should return false from undefined', () => {
      expect(isAnIP(undefined)).toEqual(false);
    });
  });

  describe('isAWebpage()', () => {
    it('should return true from https://en.wikipedia.org/wiki/Cat', () => {
      expect(isAWebpage('https://en.wikipedia.org/wiki/Cat')).toEqual(true);
    });

    it('should return true from http://yahoo.com', () => {
      expect(isAWebpage('http://yahoo.com')).toEqual(true);
    });

    it('should return false from random', () => {
      expect(isAWebpage('random')).toEqual(false);
    });

    it('should return false from extension page', () => {
      expect(isAWebpage('moz-extension://test/settings/settings.html')).toEqual(
        false,
      );
    });

    it('should return true from local file file:///home/user/test.html', () => {
      expect(isAWebpage('file:///home/user/test.html')).toEqual(true);
    });

    it('should return false from undefined', () => {
      expect(isAWebpage(undefined)).toEqual(false);
    });
  });

  describe('detectBrowser()', () => {
    afterEach(() => {
      global.browser.runtime.getURL.mockReset();
    });
    it.each([
      ['moz-extension://abc-123/', browserName.Firefox],
      ['chrome-extension://abcdef/', browserName.Chrome],
      ['safari-web-extension://x/', browserName.Unknown],
      ['about:blank', browserName.Unknown],
    ])('should detect %s as %s from the extension URL', (url, expected) => {
      global.browser.runtime.getURL.mockReturnValue(url);
      expect(detectBrowser()).toBe(expected);
    });
    it('should be unknown when the URL is not available', () => {
      global.browser.runtime.getURL.mockReturnValue(undefined);
      expect(detectBrowser()).toBe(browserName.Unknown);
    });
  });

  describe('isChrome()', () => {
    it('should return false if browserDetect is undefined', () => {
      expect(isChrome({})).toBe(false);
    });
    it('should return false if browserDetect is not Chrome', () => {
      expect(isChrome({ browserDetect: browserName.Unknown })).toBe(false);
    });
    it('should return true if browserDetect is Chrome', () => {
      expect(isChrome({ browserDetect: browserName.Chrome })).toBe(true);
    });
  });

  describe('isFirefox()', () => {
    it('should return false if browserDetect is undefined', () => {
      expect(isFirefox({})).toBe(false);
    });
    it('should return false if browserDetect is not Firefox', () => {
      expect(isFirefox({ browserDetect: browserName.Unknown })).toBe(false);
    });
    it('should return true if browserDetect is Firefox', () => {
      expect(isFirefox({ browserDetect: browserName.Firefox })).toBe(true);
    });
  });

  describe('isFirefoxAndroid()', () => {
    it('should return false if platformOs is undefined', () => {
      expect(isFirefoxAndroid({})).toBe(false);
    });
    it('should return false if platformOs is not android', () => {
      expect(
        isFirefoxAndroid({
          browserDetect: browserName.Unknown,
          platformOs: 'linux',
        }),
      ).toBe(false);
    });
    it('should return true if platformOs is android', () => {
      expect(
        isFirefoxAndroid({
          browserDetect: browserName.Firefox,
          platformOs: 'android',
        }),
      ).toBe(true);
    });
  });

  describe('isFirefoxNotAndroid()', () => {
    it('should return false if platformOs is undefined', () => {
      expect(isFirefoxNotAndroid({ browserDetect: browserName.Unknown })).toBe(
        false,
      );
    });
    it('should return true if platformOs is not android', () => {
      expect(
        isFirefoxNotAndroid({
          browserDetect: browserName.Firefox,
          platformOs: 'linux',
        }),
      ).toBe(true);
    });
    it('should return false if platformOs is android', () => {
      expect(
        isFirefoxNotAndroid({
          browserDetect: browserName.Firefox,
          platformOs: 'android',
        }),
      ).toBe(false);
    });
  });

  describe('isFirstPartyIsolate()', () => {
    beforeEach(() => {
      clearFirstPartyIsolateCache();
      resetAllWhenMocks();
      when(global.browser.cookies.getAll)
        .calledWith({ domain: '' })
        .mockResolvedValueOnce([] as never)
        .mockRejectedValueOnce(new Error('firstPartyDomain') as never)
        .mockRejectedValueOnce(new Error('Error') as never);
    });
    it('should return false if no error was caught', () => {
      return expect(isFirstPartyIsolate()).resolves.toEqual(false);
    });
    it('should return true if error was caught and message contained "firstPartyDomain"', async () => {
      await isFirstPartyIsolate(); // consume first mock
      clearFirstPartyIsolateCache();
      return expect(isFirstPartyIsolate()).resolves.toEqual(true);
    });
    it('should return false if error was caught and message did not contain "firstPartyIsolate"', async () => {
      await isFirstPartyIsolate(); // consume first mock
      clearFirstPartyIsolateCache();
      await isFirstPartyIsolate(); // consume second mock
      clearFirstPartyIsolateCache();
      return expect(isFirstPartyIsolate()).resolves.toEqual(false);
    });
  });

  describe('isFirstPartyIsolate() browser gating', () => {
    beforeEach(() => {
      clearFirstPartyIsolateCache();
      // Drop the queued answers of the tests above.
      resetAllWhenMocks();
      when(global.browser.cookies.getAll)
        .calledWith({ domain: '' })
        .mockResolvedValue([] as never);
    });
    it('should not even probe the cookies API outside of Firefox', async () => {
      await expect(
        isFirstPartyIsolate({ browserDetect: browserName.Chrome }),
      ).resolves.toEqual(false);
      expect(global.browser.cookies.getAll).not.toHaveBeenCalled();
    });
    it('should still probe when the browser is not known yet', async () => {
      await expect(isFirstPartyIsolate({})).resolves.toEqual(false);
      expect(global.browser.cookies.getAll).toHaveBeenCalledTimes(1);
    });
    it('should probe the cookies API in Firefox and cache subsequent calls', async () => {
      await expect(
        isFirstPartyIsolate({ browserDetect: browserName.Firefox }),
      ).resolves.toEqual(false);
      await expect(
        isFirstPartyIsolate({ browserDetect: browserName.Firefox }),
      ).resolves.toEqual(false);
      expect(global.browser.cookies.getAll).toHaveBeenCalledTimes(1);
    });
    it('should deduplicate concurrent in-flight probes', async () => {
      let resolveProbe!: (value: never) => void;
      when(global.browser.cookies.getAll)
        .calledWith({ domain: '' })
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveProbe = resolve;
            }) as never,
        );
      const cache = { browserDetect: browserName.Firefox };
      const first = isFirstPartyIsolate(cache);
      const second = isFirstPartyIsolate(cache);
      expect(global.browser.cookies.getAll).toHaveBeenCalledTimes(1);
      resolveProbe([] as never);
      await expect(Promise.all([first, second])).resolves.toEqual([
        false,
        false,
      ]);
    });
    it('should allow a fresh probe if clearFirstPartyIsolateCache is called mid-flight', async () => {
      let resolveFirst!: (value: never) => void;
      when(global.browser.cookies.getAll)
        .calledWith({ domain: '' })
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveFirst = resolve;
            }) as never,
        )
        .mockRejectedValueOnce(new Error('firstPartyDomain') as never);

      const cache = { browserDetect: browserName.Firefox };
      const first = isFirstPartyIsolate(cache);
      clearFirstPartyIsolateCache();
      const second = await isFirstPartyIsolate(cache);
      expect(second).toBe(true);
      expect(global.browser.cookies.getAll).toHaveBeenCalledTimes(2);

      // Settling the stale probe must not overwrite the newer cached value.
      resolveFirst([] as never);
      await expect(first).resolves.toBe(false);
      await expect(isFirstPartyIsolate(cache)).resolves.toBe(true);
      expect(global.browser.cookies.getAll).toHaveBeenCalledTimes(2);
    });
  });

  describe('localFileToRegex()', () => {
    it('should return itself if not a local file url (https://example.com)', () => {
      expect(localFileToRegex('https://example.com')).toEqual(
        'https://example.com',
      );
    });

    it('should return an escaped file url from url with RegExp special characters', () => {
      expect(localFileToRegex('file:///home/[u]ser')).toEqual(
        'file:///home/\\[u\\]ser',
      );
    });

    it('should return empty string from empty hostname', () => {
      expect(localFileToRegex('')).toEqual('');
    });
  });

  describe('matchIPInExpression()', () => {
    const ipv4Test = ipaddr.parse('1.1.1.1');
    it('should return undefined if Expression is not an IP', () => {
      expect(matchIPInExpression('test', ipv4Test)).toBeUndefined();
    });
    it('should return false if IP type is mismatched', () => {
      expect(matchIPInExpression('fd12:3456:7890:1:5555::', ipv4Test)).toEqual(
        false,
      );
    });
    it('should return undefined if CIDR notation format is not as expected', () => {
      expect(matchIPInExpression('1.1/1/1', ipv4Test)).toBeUndefined();
    });
  });

  // Non-IP strings skip ipaddr.js (slow on them); nothing it accepts may be skipped.
  describe('IP detection of unusual inputs', () => {
    const loopback = ipaddr.parse('127.0.0.1');
    it.each([
      ['0x7f.1', true],
      ['2130706433', true],
      ['::ffff:1.2.3.4', true],
      ['fe80::1%eth0', true],
      [' 1.2.3.4', false],
      ['１.2.3.4', false],
      ['example.com', false],
    ])(
      'should treat %p as an IP exactly when ipaddr.js does',
      (input, isIP) => {
        expect(ipaddr.isValid(input)).toBe(isIP);
        expect(matchIPInExpression(input, loopback) !== undefined).toBe(isIP);
        expect(matchIPInExpression(`${input}/8`, loopback) !== undefined).toBe(
          isIP,
        );
      },
    );
    it('should match the other IPv4 notations ipaddr.js understands', () => {
      expect(matchIPInExpression('0x7f.1', loopback)).toBe(true);
      expect(matchIPInExpression('2130706433', loopback)).toBe(true);
      expect(
        matchIPInExpression('::ffff:1.2.3.4', ipaddr.parse('1.2.3.4')),
      ).toBe(true);
    });
    it('should keep IPv6 addresses whole and split look-alike domains', () => {
      expect(extractMainDomain('::ffff:1.2.3.4')).toBe('::ffff:1.2.3.4');
      expect(extractMainDomain('fe80::1%eth0')).toBe('fe80::1%eth0');
      expect(extractMainDomain('１.2.3.4')).toBe('3.4');
    });
    it('should check the trimmed domain when preparing site data cleanup', () => {
      expect(prepareCleanupDomains(' 1.2.3.4', browserName.Firefox)).toEqual([
        '1.2.3.4',
      ]);
    });
  });

  describe('parseCookieStoreId()', () => {
    it('should return default if contextualIdentities is false', () => {
      expect(parseCookieStoreId(false, 'abcde')).toEqual('default');
    });

    it.each([
      ['firefox-private', 'firefox-private'],
      ['1', 'private'],
    ])(
      'should use the list that a cleanup reads for private store %p',
      (cookieStoreId, list) => {
        for (const containers of [true, false]) {
          expect(parseCookieStoreId(containers, cookieStoreId)).toEqual(list);
        }
      },
    );

    it('should return default if contextualIdentities is true and cookieStoreId is "firefox-default"', () => {
      expect(parseCookieStoreId(true, 'firefox-default')).toEqual('default');
    });

    it('should return specified cookieStoreId if contextualIdentities is true and cookieStoreId is not "firefox-default"', () => {
      expect(parseCookieStoreId(true, 'test-container')).toEqual(
        'test-container',
      );
    });

    it('should return default if contextualIdentities is true but cookieStoreId was undefined', () => {
      expect(parseCookieStoreId(true, undefined)).toEqual('default');
    });
  });

  describe('prepareCleanupDomains()', () => {
    it('should return empty array for empty domain', () => {
      expect(prepareCleanupDomains('', browserName.Firefox)).toEqual([]);
    });

    it('should return empty array for domains with only whitespaces', () => {
      expect(prepareCleanupDomains(' ', browserName.Firefox)).toEqual([]);
    });

    it('should return cleanup domains from www.example.com', () => {
      expect(
        prepareCleanupDomains('www.example.com', browserName.Firefox),
      ).toEqual(['www.example.com', '.www.example.com']);
    });

    it('should return cleanup domains from .example.com', () => {
      expect(
        prepareCleanupDomains('.example.com', browserName.Firefox),
      ).toEqual([
        'example.com',
        '.example.com',
        'www.example.com',
        '.www.example.com',
      ]);
    });

    it('should return cleanup domains from example.com', () => {
      expect(prepareCleanupDomains('example.com', browserName.Firefox)).toEqual(
        ['example.com', '.example.com', 'www.example.com', '.www.example.com'],
      );
    });

    it.each(['[::1]', '::1'])(
      'should only return origins that exist for IPv6 address %p',
      (domain) => {
        expect(prepareCleanupDomains(domain, browserName.Chrome)).toEqual([
          'http://[::1]',
          'https://[::1]',
        ]);
        expect(prepareCleanupDomains(domain, browserName.Firefox)).toEqual([
          '[::1]',
        ]);
      },
    );

    it('should return cleanup domains from example.com for Chrome without leading-dot origins', () => {
      expect(prepareCleanupDomains('example.com', browserName.Chrome)).toEqual([
        'http://example.com',
        'https://example.com',
        'http://www.example.com',
        'https://www.example.com',
      ]);
    });

    it('should return proper IPv4 address', () => {
      expect(prepareCleanupDomains('127.0.0.1', browserName.Firefox)).toEqual([
        '127.0.0.1',
      ]);
    });

    it('should return proper IPv4 address for Chrome', () => {
      expect(prepareCleanupDomains('127.0.0.1', browserName.Chrome)).toEqual([
        'http://127.0.0.1',
        'https://127.0.0.1',
      ]);
    });
    it('should return proper IPv6 address', () => {
      expect(prepareCleanupDomains('::1', browserName.Firefox)).toEqual([
        '[::1]',
      ]);
    });
    it('should return cleanup domains from www.example.com for Chrome', () => {
      expect(
        prepareCleanupDomains('www.example.com', browserName.Chrome),
      ).toEqual(['http://www.example.com', 'https://www.example.com']);
    });

    it('should treat digit-prefixed hostnames as domains rather than IPs', () => {
      expect(
        prepareCleanupDomains('123.example.com', browserName.Firefox),
      ).toEqual([
        '123.example.com',
        '.123.example.com',
        'www.123.example.com',
        '.www.123.example.com',
      ]);
    });

    it('should return proper IPv6 address for Chrome', () => {
      expect(prepareCleanupDomains('::1', browserName.Chrome)).toEqual([
        'http://[::1]',
        'https://[::1]',
      ]);
    });
  });

  describe('prepareCookieDomain()', () => {
    it('should return https://google.com', () => {
      expect(
        prepareCookieDomain({
          ...mockCookie,
          domain: 'google.com',
          path: '/',
          secure: true,
        }),
      ).toEqual('https://google.com/');
    });

    it('should return an IPv4 Address if domain was an IPv4 address', () => {
      expect(
        prepareCookieDomain({
          ...mockCookie,
          domain: '127.0.0.1',
          path: '/',
          secure: true,
        }),
      ).toEqual('https://127.0.0.1/');
    });

    it('should return a wrapped ivp6 ip cookie domain in brackets', () => {
      expect(
        prepareCookieDomain({
          ...mockCookie,
          domain: '2001:0db8:85a3:0000:0000:8a2e:0370:7334',
          path: '/',
          secure: true,
        }),
      ).toEqual('https://[2001:0db8:85a3:0000:0000:8a2e:0370:7334]/');
    });

    it('should return http://google.com with a removed leading .', () => {
      expect(
        prepareCookieDomain({
          ...mockCookie,
          domain: '.google.com',
          path: '/test',
          secure: false,
        }),
      ).toEqual('http://google.com/test');
    });

    it('should return local file path for cookie from local file', () => {
      expect(
        prepareCookieDomain({ ...mockCookie, domain: '', path: '/home/user' }),
      ).toEqual('file:///home/user');
    });

    it('should return domain ending with a dot if supplied', () => {
      expect(
        prepareCookieDomain({
          ...mockCookie,
          domain: 'example.com.',
          secure: true,
        }),
      ).toEqual('https://example.com./');
    });
  });

  describe('returnMatchedExpressionObject()', () => {
    const state: State = {
      ...initialState,
      lists: {
        default: [
          {
            expression: '*.expression.com',
            listType: ListType.WHITE,
            storeId: 'default',
          },
        ],
      },
    };
    it.each([
      ['Example.com', 'https://example.com/'],
      ['www.example.com', 'https://www.example.com/'],
      ['https://example.com/path?a=b', 'https://example.com/'],
      ['example.com:8080', 'http://example.com:8080/'],
      ['localhost:3000', 'http://localhost:3000/'],
      ['münchen.de', 'https://münchen.de/'],
      ['*.München.de', 'https://a.münchen.de/'],
      ['https://*.example.com/*', 'https://a.example.com/'],
      ['*.Exam*ple.com', 'https://a.exam-ple.com/'],
      ['[::1]', 'http://[::1]/'],
      ['http://10.0.0.1:81/', 'http://10.0.0.1/'],
      ['/^Example/', 'https://Example.com/', false],
      ['*.www.example.com', 'https://example.com/', false],
      ['example.com', 'https://a.example.com/', false],
    ])('should let %p match %p (%p)', (expression, url, matches = true) => {
      const exp = { expression, listType: ListType.WHITE, storeId: 'default' };
      expect(
        returnMatchedExpressionObject(
          { ...state, lists: { default: [exp] } },
          'default',
          getHostname(url),
        ),
      ).toBe(matches ? exp : undefined);
    });
    it('should return a matched expression', () => {
      const results = returnMatchedExpressionObject(
        state,
        'default',
        'expression.com',
      );
      expect(results).toEqual(
        expect.objectContaining({ expression: '*.expression.com' }),
      );
    });
    it('should return undefined', () => {
      const results = returnMatchedExpressionObject(
        state,
        'firefox-container-1',
        'expression.com',
      );
      expect(results).toEqual(undefined);
    });
    it('should remember the result for a hostname, also when nothing matched', () => {
      const ipState: State = {
        ...initialState,
        lists: {
          default: [
            { expression: '10.0.0.0/8', listType: ListType.WHITE, storeId: '' },
          ],
        },
      };
      const spy = jest.spyOn(Libs, 'matchIPInExpression');
      for (let i = 0; i < 3; i++) {
        expect(
          returnMatchedExpressionObject(ipState, 'default', '10.1.2.3'),
        ).toBe(ipState.lists.default[0]);
        expect(
          returnMatchedExpressionObject(ipState, 'default', '192.168.0.1'),
        ).toBeUndefined();
      }
      expect(spy).toHaveBeenCalledTimes(2);
      spy.mockRestore();
    });
    it('should give a fresh answer for a changed list', () => {
      const before = returnMatchedExpressionObject(
        state,
        'default',
        'sub.expression.com',
      );
      expect(before).toBe(state.lists.default[0]);
      const changed: State = {
        ...state,
        lists: {
          default: [
            { expression: 'other.com', listType: ListType.GREY, storeId: '' },
          ],
        },
      };
      expect(
        returnMatchedExpressionObject(changed, 'default', 'sub.expression.com'),
      ).toBeUndefined();
    });
    it('should preserve first-match-wins priority across exact, suffix, fallback, and IP rules', () => {
      const priorityState: State = {
        ...initialState,
        lists: {
          default: [
            {
              expression: '*.white-first.com',
              listType: ListType.WHITE,
              storeId: 'default',
            },
            {
              expression: '/^regex-first\\..*$/',
              listType: ListType.WHITE,
              storeId: 'default',
            },
            {
              expression: '10.0.0.0/8',
              listType: ListType.WHITE,
              storeId: 'default',
            },
            {
              expression: 'exact-first.com',
              listType: ListType.WHITE,
              storeId: 'default',
            },
            {
              expression: 'sub.white-first.com',
              listType: ListType.GREY,
              storeId: 'default',
            },
            {
              expression: 'regex-first.org',
              listType: ListType.GREY,
              storeId: 'default',
            },
            {
              expression: '10.1.2.3',
              listType: ListType.GREY,
              storeId: 'default',
            },
            {
              expression: '/^exact-first\\.com$/',
              listType: ListType.GREY,
              storeId: 'default',
            },
            {
              expression: '*.white-first.com',
              listType: ListType.GREY,
              storeId: 'default',
            },
          ],
        },
      };

      expect(
        returnMatchedExpressionObject(
          priorityState,
          'default',
          'sub.white-first.com',
        ),
      ).toBe(priorityState.lists.default[0]);
      expect(
        returnMatchedExpressionObject(
          priorityState,
          'default',
          'regex-first.org',
        ),
      ).toBe(priorityState.lists.default[1]);
      expect(
        returnMatchedExpressionObject(priorityState, 'default', '10.1.2.3'),
      ).toBe(priorityState.lists.default[2]);
      expect(
        returnMatchedExpressionObject(
          priorityState,
          'default',
          'exact-first.com',
        ),
      ).toBe(priorityState.lists.default[3]);
    });
    it('should handle >1,000 unique non-IP and IP hosts accurately', () => {
      const largeState: State = {
        ...initialState,
        lists: {
          default: [
            ...Array.from({ length: 1200 }, (_, i) => ({
              expression: i % 2 === 0 ? `*.host${i}.com` : `exact${i}.com`,
              listType: ListType.WHITE,
              storeId: 'default',
            })),
            {
              expression: '10.0.0.0/8',
              listType: ListType.WHITE,
              storeId: 'default',
            },
          ],
        },
      };

      const ctor = jest.spyOn(global, 'RegExp');
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < 1200; i++) {
          const host = i % 2 === 0 ? `sub.host${i}.com` : `exact${i}.com`;
          expect(
            returnMatchedExpressionObject(largeState, 'default', host),
          ).toBe(largeState.lists.default[i]);
        }
      }
      expect(ctor).not.toHaveBeenCalled();
      ctor.mockRestore();

      // Exceed MAX_CACHED_MATCHES (1000) for IP lookups to exercise bounded eviction
      for (let i = 0; i < 1050; i++) {
        const ip = `10.0.${(i >> 8) & 255}.${i & 255}`;
        expect(returnMatchedExpressionObject(largeState, 'default', ip)).toBe(
          largeState.lists.default[1200],
        );
      }
      expect(
        returnMatchedExpressionObject(largeState, 'default', '192.168.1.1'),
      ).toBeUndefined();
    });
  });

  describe('returnOptionalCookieAPIAttributes()', () => {
    it('should return an object with an undefined firstPartyDomain if browser was Firefox and firstPartyDomain was not already defined.', () => {
      const state = {
        ...initialState,
        cache: {
          browserDetect: browserName.Firefox,
        },
      };
      const cookieAPIAttributes = {
        ...mockCookie,
        domain: 'example.com',
      };
      const results = returnOptionalCookieAPIAttributes(
        state,
        cookieAPIAttributes,
      );
      expect(results).toEqual(
        expect.objectContaining({
          domain: 'example.com',
          firstPartyDomain: undefined,
        }),
      );
    });

    it('should return an object the same object with a firstPartyDomain if browser was firefox and firstPartyDomain was given', () => {
      const state = {
        ...initialState,
        cache: {
          browserDetect: browserName.Firefox,
        },
      };
      const cookieAPIAttributes = {
        ...mockCookie,
        domain: 'example.com',
        firstPartyDomain: 'example.com',
      };
      const results = returnOptionalCookieAPIAttributes(
        state,
        cookieAPIAttributes,
      );
      expect(results).toEqual(
        expect.objectContaining({
          domain: 'example.com',
          firstPartyDomain: 'example.com',
        }),
      );
    });

    it('should return an object with no firstPartyDomain (Browser other than FF)', () => {
      const state = {
        ...initialState,
        cache: {
          browserDetect: browserName.Chrome,
        },
      };
      const cookieAPIAttributes = {
        ...mockCookie,
        firstPartyDomain: '',
      };
      const results = returnOptionalCookieAPIAttributes(
        state,
        cookieAPIAttributes,
      );
      expect(results).not.toHaveProperty('firstPartyDomain');
    });

    it('should drop an undefined partitionKey and keep a given one', () => {
      const state = { cache: { browserDetect: browserName.Chrome } };
      expect(
        returnOptionalCookieAPIAttributes(state, { partitionKey: undefined }),
      ).not.toHaveProperty('partitionKey');
      expect(
        returnOptionalCookieAPIAttributes(state, { partitionKey: {} }),
      ).toEqual({ partitionKey: {} });
      expect(
        returnOptionalCookieAPIAttributes(state, {
          partitionKey: { topLevelSite: 'https://example.com' },
        }),
      ).toEqual({ partitionKey: { topLevelSite: 'https://example.com' } });
    });
  });

  describe('showNotification()', () => {
    beforeAll(() => {
      when(global.browser.notifications.create)
        .calledWith(expect.any(String), expect.any(Object))
        .mockResolvedValue('testID' as never);
      when(global.browser.notifications.clear)
        .calledWith(expect.any(String))
        .mockResolvedValue(true as never);
      when(global.browser.i18n.getMessage)
        .calledWith('manualActionNotification')
        .mockReturnValue('manual');
      when(global.browser.runtime.getManifest)
        .calledWith()
        .mockReturnValue({ version: '3.99.99' });
      when(global.browser.runtime.getURL)
        .calledWith(expect.anything())
        .mockReturnValue('');
    });
    afterAll(() => {
      global.browser.i18n.getMessage.mockClear();
      global.browser.runtime.getManifest.mockClear();
      global.browser.runtime.getURL.mockClear();
      jest.clearAllTimers();
    });

    it('should expect one call to browser.notifications.create with default title', async () => {
      const spyTimeout = jest.spyOn(global, 'setTimeout');
      showNotification({ duration: 1, msg: 'Test Notification' });
      expect(global.browser.notifications.create).toHaveBeenCalled();
      expect(global.browser.notifications.create.mock.calls[0][0]).toEqual(
        expect.stringContaining('CAD-notification-'),
      );
      expect(global.browser.notifications.create.mock.calls[0][1]).toEqual(
        expect.objectContaining({
          message: 'Test Notification',
          title: 'CAD 3.99.99 - manual',
          type: 'basic',
        }),
      );
      expect(spyTimeout).toHaveBeenCalled();
      expect(spyTimeout).toHaveBeenCalledWith(expect.any(Function), 1000);

      jest.runAllTimers();
      expect(browser.notifications.clear).toHaveBeenCalledTimes(1);
    });

    it('should expect one call to browser.notifications.create with custom title', async () => {
      showNotification({
        duration: 1,
        msg: 'Test Notification',
        title: 'custom',
      });
      expect(global.browser.notifications.create).toHaveBeenCalled();
      expect(global.browser.notifications.create.mock.calls[0][1]).toEqual(
        expect.objectContaining({
          message: 'Test Notification',
          title: 'CAD 3.99.99 - custom',
          type: 'basic',
        }),
      );
    });

    it('should not show notification if display was false', async () => {
      showNotification(
        {
          duration: 1,
          msg: 'Unshown Notification',
        },
        false,
      );
      expect(global.browser.notifications.create).not.toHaveBeenCalled();
    });
  });

  describe('sleep()', () => {
    jest.useFakeTimers();
    const spySetTimeout = jest.spyOn(global, 'setTimeout');
    afterEach(() => {
      spySetTimeout.mockClear();
      jest.clearAllTimers();
    });

    it('setTimeout in Promise should be set to 250ms if input was 100', () => {
      expect.assertions(3);
      const result = sleep(100).then((r) => {
        expect(r).toEqual(undefined);
        expect(spySetTimeout).toHaveBeenCalledTimes(1);
        expect(spySetTimeout).toHaveBeenCalledWith(expect.any(Function), 250);
      });
      jest.runAllTimers();
      return result;
    });

    it('setTimeout in Promise should be set to 1500ms if input was 1500', () => {
      expect.assertions(3);
      const result = sleep(1500).then((r) => {
        expect(r).toEqual(undefined);
        expect(spySetTimeout).toHaveBeenCalledTimes(1);
        expect(spySetTimeout).toHaveBeenCalledWith(expect.any(Function), 1500);
      });
      jest.runAllTimers();
      return result;
    });

    it('setTimeout in Promise should be set to 2147483500ms if input was greater than 2147483500', () => {
      expect.assertions(3);
      const result = sleep(2345678901).then((r) => {
        expect(r).toEqual(undefined);
        expect(spySetTimeout).toHaveBeenCalledTimes(1);
        expect(spySetTimeout).toHaveBeenCalledWith(
          expect.any(Function),
          2147483500,
        );
      });
      jest.runAllTimers();
      return result;
    });
  });

  describe('trimDot()', () => {
    it('should return example.com with no leading dots', () => {
      const results = trimDot('.example.com');
      expect(results).toEqual('example.com');
    });
    it('should return example.com with no leading and ending dots', () => {
      const results = trimDot('.example.com.');
      expect(results).toEqual('example.com');
    });
  });

  describe('throwErrorNotification()', () => {
    beforeAll(() => {
      when(global.browser.notifications.create)
        .calledWith(expect.any(String), expect.any(Object))
        .mockResolvedValue('testID' as never);
      when(global.browser.notifications.clear)
        .calledWith(expect.any(String))
        .mockResolvedValue(true as never);
      when(global.browser.i18n.getMessage)
        .calledWith('errorText')
        .mockReturnValue('Error!');
      when(global.browser.runtime.getManifest)
        .calledWith()
        .mockReturnValue({ version: '3.99.99' });
      when(global.browser.runtime.getURL)
        .calledWith(expect.anything())
        .mockReturnValue('');
    });
    beforeEach(() => {
      jest.spyOn(global, 'setTimeout');
    });
    afterEach(() => {
      jest.clearAllTimers();
    });
    afterAll(() => {
      global.browser.i18n.getMessage.mockClear();
      global.browser.runtime.getManifest.mockClear();
      global.browser.runtime.getURL.mockClear();
    });

    it('should expect one call to browser.notifications.create', () => {
      throwErrorNotification({ name: 'Test Error', message: 'An ERROR!' }, 1);
      expect(global.browser.notifications.create).toHaveBeenCalled();
      expect(global.browser.notifications.create.mock.calls[0][0]).toEqual(
        expect.stringContaining('CAD-notification-failed-'),
      );
      expect(global.browser.notifications.create.mock.calls[0][1]).toEqual(
        expect.objectContaining({
          message: 'An ERROR!',
          title: 'Error!',
          type: 'basic',
        }),
      );
      expect(setTimeout).toHaveBeenCalled();
      expect(setTimeout).toHaveBeenCalledWith(expect.any(Function), 1000);
      jest.runAllTimers();
      expect(browser.notifications.clear).toHaveBeenCalledTimes(1);
    });

    it('should use the red icon, which exists in the extension', () => {
      throwErrorNotification({ name: 'Test Error', message: 'An ERROR!' }, 1);
      expect(global.browser.runtime.getURL).toHaveBeenCalledWith(
        'icons/icon_48_red.png',
      );
    });
  });

  describe('validateExpressionDomain()', () => {
    when(global.browser.i18n.getMessage)
      .calledWith(expect.any(String))
      .mockReturnValue('message');
    when(global.browser.i18n.getMessage)
      .calledWith(expect.any(String), expect.any(Array))
      .mockReturnValue(`message with substitution array`);
    it('should return invalid message on "" input', () => {
      validateExpressionDomain('');
      expect(global.browser.i18n.getMessage).toHaveBeenCalledWith(
        'inputErrorEmpty',
      );
    });
    it('should return invalid message on invalid RegExp', () => {
      validateExpressionDomain('/abc(def]/');
      expect(global.browser.i18n.getMessage).toHaveBeenCalledWith(
        'inputErrorRegExp',
        [expect.any(String)],
      );
    });
    it('should return invalid message on start slash missing end slash', () => {
      validateExpressionDomain('/abc');
      expect(global.browser.i18n.getMessage).toHaveBeenCalledWith(
        'inputErrorSlashStartMissingEnd',
      );
    });
    it.each([
      ['/', 'inputErrorSlashStartMissingEnd'],
      ['//', 'inputErrorEmpty'],
    ])('should reject %p, which would match every site', (input, message) => {
      validateExpressionDomain(input);
      expect(global.browser.i18n.getMessage).toHaveBeenCalledWith(message);
    });
    it('should return invalid message on end slash missing start slash', () => {
      validateExpressionDomain('abc/');
      expect(global.browser.i18n.getMessage).toHaveBeenCalledWith(
        'inputErrorSlashEndMissingStart',
      );
    });
    it('should return invalid message on comma usage outside of RegExp', () => {
      validateExpressionDomain('a,b');
      expect(global.browser.i18n.getMessage).toHaveBeenCalledWith(
        'inputErrorComma',
      );
    });
    it('should return invalid message on spaces between words.', () => {
      validateExpressionDomain('test expression');
      expect(global.browser.i18n.getMessage).toHaveBeenCalledWith(
        'inputErrorSpace',
      );
    });
    it('should return empty string if valid domain expression', () => {
      const r = validateExpressionDomain('test');
      expect(global.browser.i18n.getMessage).not.toHaveBeenCalled();
      expect(r).toEqual('');
    });
    it('should return empty string if valid RegExp', () => {
      const r = validateExpressionDomain('/[Rr]eg[Ee]xp.com/');
      expect(global.browser.i18n.getMessage).not.toHaveBeenCalled();
      expect(r).toEqual('');
    });
  });
});
