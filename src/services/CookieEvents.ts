/**
 * Copyright (c) 2017-2022 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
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

import { extractMainDomain, getHostname } from './Libs';
import StoreUser from './StoreUser';
import TabEvents from './TabEvents';

type CookieChange = {
  removed: boolean;
  cookie: browser.cookies.Cookie;
  cause: browser.cookies.OnChangedCause;
};

// A page often sets many cookies at once. Wait for the burst to end and look up the active tabs once.
const COALESCE_MS = 250;

export default class CookieEvents extends StoreUser {
  /** Resolves once the changes collected in this burst have been handled. */
  public static onCookieChanged(changeInfo: CookieChange): Promise<void> {
    // Truncate cookie value (purely for debug) without mutating the incoming event object.
    const sanitized: CookieChange = {
      ...changeInfo,
      cookie: {
        ...changeInfo.cookie,
        value: '***',
      },
    };
    CookieEvents.pending.set(
      extractMainDomain(sanitized.cookie.domain),
      sanitized,
    );
    CookieEvents.burst ??= new Promise<void>((resolve) =>
      setTimeout(resolve, COALESCE_MS),
    ).then(CookieEvents.processPending);
    return CookieEvents.burst;
  }

  private static async processPending(): Promise<void> {
    const changes = new Map(CookieEvents.pending);
    CookieEvents.pending.clear();
    CookieEvents.burst = undefined;
    // Get the current active tab(s)
    const tabQuery = await browser.tabs.query({
      active: true,
      windowType: 'normal',
    });
    tabQuery.forEach((tab) => {
      // Tabs.id with tabs.TAB_ID_NONE do not host content tabs
      // Tabs.url is always present as we already have the 'tabs' permission.
      if (
        tab.id === undefined ||
        tab.id === browser.tabs.TAB_ID_NONE ||
        !tab.url
      )
        return;
      const changeInfo = changes.get(extractMainDomain(getHostname(tab.url)));
      // Force Tab Update function
      if (changeInfo)
        TabEvents.onTabUpdate(tab.id, { cookieChanged: changeInfo }, tab);
    });
  }

  private static pending = new Map<string, CookieChange>();
  private static burst: Promise<void> | undefined;
}
