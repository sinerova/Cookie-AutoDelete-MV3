/**
 * Copyright (c) 2020-2022 Kenneth Tran and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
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

import { when } from 'jest-when';

import CookieEvents from '../../src/services/CookieEvents';
import * as Lib from '../../src/services/Libs';
import TabEvents from '../../src/services/TabEvents';

jest.requireActual('../../src/services/Libs');
const spyLib: JestSpyObject = global.generateSpies(Lib);

const defaultCookie = {
  domain: 'domain.com',
  hostOnly: false,
  httpOnly: false,
  name: 'CookieName',
  path: '/',
  sameSite: 'no_restriction',
  secure: false,
  session: true,
  storeId: 'firefox-default',
  value: 'CookieValue',
} as browser.cookies.Cookie;

const defaultTab: browser.tabs.Tab = {
  active: true,
  cookieStoreId: 'firefox-container-00',
  hidden: false,
  highlighted: false,
  incognito: false,
  id: 1,
  index: 0,
  isArticle: false,
  isInReaderMode: false,
  lastAccessed: 12345678,
  pinned: false,
  url: 'https://domain.com',
  windowId: 1,
};

// Fast-forwards through the 250 ms window in which CookieEvents collects a burst.
const settle = async (pending: Promise<unknown>): Promise<void> => {
  await jest.advanceTimersByTimeAsync(250);
  await pending;
};

describe('CookieEvents', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  when(global.browser.tabs.query)
    .calledWith({ active: true, windowType: 'normal' })
    .mockResolvedValue([
      defaultTab,
      { ...defaultTab, url: 'https://example.com' },
    ] as never);

  describe('onCookieChanged()', () => {
    const spyTabUpdate = jest.spyOn(TabEvents, 'onTabUpdate');

    it('should do nothing if cookie is not part of any active tabs', async () => {
      await settle(
        CookieEvents.onCookieChanged({
          removed: false,
          cookie: { ...defaultCookie, domain: '1.1.1.1' },
          cause: 'overwrite',
        }),
      );
      expect(spyTabUpdate).not.toHaveBeenCalled();
    });

    it('should force update that active tab if the domain matches', async () => {
      await settle(
        CookieEvents.onCookieChanged({
          removed: false,
          cookie: defaultCookie,
          cause: 'overwrite',
        }),
      );
      expect(spyTabUpdate).toHaveBeenCalledTimes(1);
      expect(spyTabUpdate.mock.calls[0][1].cookieChanged).toHaveProperty(
        'cookie.value',
        '***',
      );
    });

    it('should look at the tabs once for a burst of cookie changes', async () => {
      when(global.browser.tabs.query)
        .calledWith({ active: true, windowType: 'normal' })
        .mockResolvedValue([defaultTab] as never);
      global.browser.tabs.query.mockClear();
      const burst = ['a', 'b', 'c', 'd'].map((name) =>
        CookieEvents.onCookieChanged({
          removed: false,
          cookie: { ...defaultCookie, name },
          cause: 'explicit',
        }),
      );
      await settle(Promise.all(burst));
      expect(global.browser.tabs.query).toHaveBeenCalledTimes(1);
      expect(spyTabUpdate).toHaveBeenCalledTimes(1);
    });

    it('should not force tab update if tab url is undefined', async () => {
      when(global.browser.tabs.query)
        .calledWith({ active: true, windowType: 'normal' })
        .mockResolvedValue([{ ...defaultTab, url: undefined }] as never);
      await settle(
        CookieEvents.onCookieChanged({
          removed: false,
          cookie: defaultCookie,
          cause: 'overwrite',
        }),
      );
      expect(spyLib.getHostname).not.toHaveBeenCalled();
    });

    it('should not force tab update if tab id is undefined', async () => {
      when(global.browser.tabs.query)
        .calledWith({ active: true, windowType: 'normal' })
        .mockResolvedValue([{ ...defaultTab, id: undefined }] as never);
      await settle(
        CookieEvents.onCookieChanged({
          removed: false,
          cookie: defaultCookie,
          cause: 'overwrite',
        }),
      );
      expect(spyLib.getHostname).not.toHaveBeenCalled();
    });
  });
});
