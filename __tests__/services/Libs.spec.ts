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
  createPartialTabInfo,
  extractMainDomain,
  getAllCookiesForDomain,
  getContainerExpressionDefault,
  getHostname,
  getMatchedExpressions,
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
import { sampleTab } from './fixtures';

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

    it('should do nothing if output=false', () => {
      cadLog({ msg: 'nothing' }, false);
      expect(global.console.debug).not.toHaveBeenCalled();
    });

    it('should output to debug when no type is given', () => {
      cadLog({ msg: 'noType' }, true);
      expect(global.console.debug.mock.calls).toEqual([
        ['CAD_0.12.34 - debug - noType\n'],
      ]);
    });

    it.each(['debug', 'error', 'info', 'log', 'warn'] as const)(
      'should output to %s when that is the type',
      (type) => {
        cadLog({ msg: 'typed', type }, true);
        expect(global.console[type].mock.calls).toEqual([
          [`CAD_0.12.34 - ${type} - typed\n`],
        ]);
      },
    );

    it.each([
      [{ a: 'abc' }, '{\n  "a": "abc"\n}'],
      [[new Error('why')], '[\n  "Error: why"\n]'],
      [123, '123'],
      [true, 'true'],
      ['test', 'test'],
      [undefined, ''],
    ])('should print the data %p', (x, output) => {
      cadLog({ msg: 'data', x }, true);
      expect(global.console.debug.mock.calls).toEqual([
        [`CAD_0.12.34 - debug - data\n${output}`],
      ]);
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
    it.each([
      ['file:///home/user/file.html', 'file:///home/user/file.html'],
      ['work-12345678.workplace.com', 'workplace.com'],
      ['domain.com', 'domain.com'],
      ['sub.domain.com', 'domain.com'],
      ['sub.example.co.uk', 'example.co.uk'],
      ['sub.example.co.uk.', 'example.co.uk.'],
      ['sub.example.com.br', 'example.com.br'],
      ['127.0.0.1', '127.0.0.1'],
      ['srv-test01', 'srv-test01'],
      ['test.i2p', 'test.i2p'],
      ['.domain.com.', 'domain.com.'],
      ['.domain.com', 'domain.com'],
      ['local', 'local'],
      ['', ''],
      // Two-letter names under generic top-level domains.
      ['mail.qq.com', 'qq.com'],
      ['sub.vk.com', 'vk.com'],
      ['support.hp.com', 'hp.com'],
    ])('should turn %p into %p', (input, expected) => {
      expect(extractMainDomain(input)).toEqual(expected);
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
        .calledWith({ domain: 'cad.invalid' })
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
        .calledWith({ domain: 'cad.invalid' })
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
        .calledWith({ domain: 'cad.invalid' })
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
    it.each([
      ['https://en.wikipedia.org/wiki/Cat', 'en.wikipedia.org'],
      ['http://yahoo.com', 'yahoo.com'],
      [
        'https://www1.scotiaonline.scotiabank.com/a.bns',
        'scotiaonline.scotiabank.com',
      ],
      ['https://wwws.mint.com', 'mint.com'],
      ['file:///home/user/folder/file.html', 'file:///home/user/folder'],
      ['file:///C:/test.html', 'file:///C:'],
      ['', ''],
      ['test', ''],
      // "www" is only a prefix when a whole domain follows.
      ['https://www.com', 'www.com'],
      ['https://www2.org', 'www2.org'],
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
      expect(
        getMatchedExpressions(searchLists, 'default', 'badgithub.com', true),
      ).toEqual([]);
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

  describe('getStoreId()', () => {
    it.each([
      ['firefox-default', browserName.Firefox, false, 'default'],
      ['firefox-private', browserName.Firefox, false, 'firefox-private'],
      ['firefox-private', browserName.Firefox, true, 'firefox-private'],
      ['firefox-container-1', browserName.Firefox, true, 'firefox-container-1'],
      ['firefox-container-1', browserName.Firefox, false, 'default'],
      ['0', browserName.Chrome, false, 'default'],
      ['1', browserName.Chrome, false, 'private'],
    ])(
      'should store %s of %s (containers: %s) as %s',
      (storeId, browserDetect, value, expected) => {
        const name = SettingID.CONTEXTUAL_IDENTITIES;
        expect(
          getStoreId(
            {
              ...initialState,
              cache: { browserDetect },
              settings: { [name]: { name, value } },
            },
            storeId,
          ),
        ).toEqual(expected);
      },
    );
  });

  describe('globExpressionToRegExp', () => {
    it.each([
      ['example.com', 'example.com', true],
      ['example.com', 'badexample.com', false],
      ['*.example.com', 'example.com', true],
      ['*.example.com', 'a.example.com', true],
      ['*.example.com', 'a.b.example.com', true],
      ['*.example.com', 'a.b-c.example.com', true],
      ['*.example.com', 'a.b_c.example.com', true],
      ['*.example.com', 'badexample.com', false],
      ['*.example.com', 'bad.example.com.others.org', false],
      ['git*b.com', 'github.com', true],
      ['*.git*b.com', 'sub.gitlab.com', true],
      ['[*]', '[2a03:4000:6:310e:216:3eff:fe53:99b3]', true],
      [
        '[2a03:4000:6:310e:216:3eff:fe53:99b3]',
        '[2a03:4000:6:310e:216:3eff:fe53:99b3]',
        true,
      ],
      ['/^git[hub]{3}.com$/', 'github.com', true],
      // Only a leading "*." stands for "this domain and its subdomains".
      ['*.test*.com', 'sub.testcom.com', true],
      ['*.test*.com', 'tests.com', true],
      ['*.test*.com', 'test.com', true],
      ['*.test*.com', 'a.test.com', true],
      ['foo(bar).com', 'foo(bar).com', true],
      [
        localFileToRegex('file:///C:/my(folder)'),
        'file:///C:/my(folder)',
        true,
      ],
    ])('should let %p match %p: %p', (glob, hostname, expected) => {
      expect(new RegExp(globExpressionToRegExp(glob)).test(hostname)).toBe(
        expected,
      );
    });
    it('should equal ^.*$ for just *', () => {
      const regExp = new RegExp(globExpressionToRegExp('*'));
      expect(regExp.toString()).toEqual('/^.*$/');
    });
    it('should escape all backslash properly. (should only fail on pre-3.6.0)', () => {
      expect(globExpressionToRegExp('test\\abc')).toEqual('^test\\\\abc$');
    });
  });

  describe('isAnIP()', () => {
    it.each([
      ['https://work-12345678.workplace.com', false],
      ['https://en.wikipedia.org/wiki/Cat', false],
      ['random', false],
      ['moz-extension://test/settings/settings.html', false],
      [undefined, false],
      ['http://192.168.1.1/', true],
      ['https://192.168.1.1/', true],
      ['https://[2607:f8b0:4006:81a:0:0:0:200e]', true],
      ['https://[2001:4860:4860::8888]', true],
    ])('%p: %p', (url, expected) => {
      expect(isAnIP(url)).toEqual(expected);
    });
  });

  describe('isAWebpage()', () => {
    it.each([
      ['https://en.wikipedia.org/wiki/Cat', true],
      ['http://yahoo.com', true],
      ['file:///home/user/test.html', true],
      ['random', false],
      ['moz-extension://test/settings/settings.html', false],
      [undefined, false],
    ])('%p: %p', (url, expected) => {
      expect(isAWebpage(url)).toEqual(expected);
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

  describe('isChrome(), isFirefox(), isFirefoxAndroid(), isFirefoxNotAndroid()', () => {
    const { Chrome, Firefox, Unknown } = browserName;
    it.each<[CacheMap, boolean[]]>([
      [{}, [false, false, false, false]],
      [
        { browserDetect: Unknown, platformOs: 'linux' },
        [false, false, false, false],
      ],
      [
        { browserDetect: Chrome, platformOs: 'linux' },
        [true, false, false, false],
      ],
      [{ browserDetect: Firefox }, [false, true, false, false]],
      [
        { browserDetect: Firefox, platformOs: 'linux' },
        [false, true, false, true],
      ],
      [
        { browserDetect: Firefox, platformOs: 'android' },
        [false, true, true, false],
      ],
    ])('%p: %p', (cache, expected) => {
      expect(
        [isChrome, isFirefox, isFirefoxAndroid, isFirefoxNotAndroid].map((is) =>
          is(cache),
        ),
      ).toEqual(expected);
    });
  });

  describe('isFirstPartyIsolate()', () => {
    beforeEach(() => {
      resetAllWhenMocks();
      when(global.browser.cookies.getAll)
        .calledWith({ domain: 'cad.invalid' })
        .mockResolvedValueOnce([] as never)
        .mockRejectedValueOnce(new Error('firstPartyDomain') as never)
        .mockRejectedValueOnce(new Error('Error') as never);
    });
    it('should return false if no error was caught', () => {
      return expect(isFirstPartyIsolate()).resolves.toEqual(false);
    });
    it('should return true if error was caught and message contained "firstPartyDomain"', async () => {
      await isFirstPartyIsolate(); // consume first mock
      return expect(isFirstPartyIsolate()).resolves.toEqual(true);
    });
    it('should return false if error was caught and message did not contain "firstPartyIsolate"', async () => {
      await isFirstPartyIsolate(); // consume first mock
      await isFirstPartyIsolate(); // consume second mock
      return expect(isFirstPartyIsolate()).resolves.toEqual(false);
    });
  });

  describe('isFirstPartyIsolate() browser gating', () => {
    beforeEach(() => {
      // Drop the queued answers of the tests above.
      resetAllWhenMocks();
      when(global.browser.cookies.getAll)
        .calledWith({ domain: 'cad.invalid' })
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
    it('should notice when the setting is turned on', async () => {
      const cache = { browserDetect: browserName.Firefox };
      await expect(isFirstPartyIsolate(cache)).resolves.toEqual(false);
      global.browser.cookies.getAll.mockRejectedValueOnce(
        new Error('firstPartyDomain'),
      );
      await expect(isFirstPartyIsolate(cache)).resolves.toEqual(true);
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
    const { Chrome, Firefox } = browserName;
    const withWww = [
      'example.com',
      '.example.com',
      'www.example.com',
      '.www.example.com',
    ];
    it.each([
      ['', Firefox, []],
      [' ', Firefox, []],
      ['www.example.com', Firefox, ['www.example.com', '.www.example.com']],
      ['.example.com', Firefox, withWww],
      ['example.com', Firefox, withWww],
      [
        '123.example.com',
        Firefox,
        [
          '123.example.com',
          '.123.example.com',
          'www.123.example.com',
          '.www.123.example.com',
        ],
      ],
      ['127.0.0.1', Firefox, ['127.0.0.1']],
      ['::1', Firefox, ['[::1]']],
      ['[::1]', Firefox, ['[::1]']],
      // Chrome has no origins with a leading dot.
      [
        'example.com',
        Chrome,
        [
          'http://example.com',
          'https://example.com',
          'http://www.example.com',
          'https://www.example.com',
        ],
      ],
      [
        'www.example.com',
        Chrome,
        ['http://www.example.com', 'https://www.example.com'],
      ],
      ['127.0.0.1', Chrome, ['http://127.0.0.1', 'https://127.0.0.1']],
      ['::1', Chrome, ['http://[::1]', 'https://[::1]']],
      ['[::1]', Chrome, ['http://[::1]', 'https://[::1]']],
    ])('%p in %s: %p', (domain, bName, expected) => {
      expect(prepareCleanupDomains(domain, bName)).toEqual(expected);
    });
  });

  describe('prepareCookieDomain()', () => {
    it.each([
      ['google.com', '/', true, 'https://google.com/'],
      ['.google.com', '/test', false, 'http://google.com/test'],
      ['example.com.', '/', true, 'https://example.com./'],
      ['127.0.0.1', '/', true, 'https://127.0.0.1/'],
      [
        '2001:0db8:85a3:0000:0000:8a2e:0370:7334',
        '/',
        true,
        'https://[2001:0db8:85a3:0000:0000:8a2e:0370:7334]/',
      ],
      ['', '/home/user', true, 'file:///home/user'],
    ])(
      'domain %p, path %p, secure %p: %p',
      (domain, path, secure, expected) => {
        expect(
          prepareCookieDomain({ ...mockCookie, domain, path, secure }),
        ).toEqual(expected);
      },
    );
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
      jest.useFakeTimers();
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
      jest.useRealTimers();
      global.browser.i18n.getMessage.mockClear();
      global.browser.runtime.getManifest.mockClear();
      global.browser.runtime.getURL.mockClear();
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
      jest.useFakeTimers();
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
      jest.useRealTimers();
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
    beforeEach(() => {
      global.browser.i18n.getMessage.mockImplementation(
        (key: string, args?: string[]) =>
          args ? 'message with substitution array' : 'message',
      );
    });
    it.each([
      ['', 'inputErrorEmpty'],
      ['/abc', 'inputErrorSlashStartMissingEnd'],
      ['abc/', 'inputErrorSlashEndMissingStart'],
      ['a,b', 'inputErrorComma'],
      ['test expression', 'inputErrorSpace'],
      // These would match every site.
      ['/', 'inputErrorSlashStartMissingEnd'],
      ['//', 'inputErrorEmpty'],
    ])('should reject %p with %s', (input, message) => {
      expect(validateExpressionDomain(input)).toBe('message');
      expect(global.browser.i18n.getMessage.mock.calls).toEqual([[message]]);
    });
    it('should reject an invalid RegExp and say why', () => {
      expect(validateExpressionDomain('/abc(def]/')).toBe(
        'message with substitution array',
      );
      expect(global.browser.i18n.getMessage).toHaveBeenCalledWith(
        'inputErrorRegExp',
        [expect.any(String)],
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
