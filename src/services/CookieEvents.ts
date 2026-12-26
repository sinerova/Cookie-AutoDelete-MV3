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

// A page often sets many cookies at once. Wait for the burst to end and look up the active tabs once.
const COALESCE_MS = 250;

export default class CookieEvents extends StoreUser {
  /** Resolves once the changes collected in this burst have been handled. */
  public static onCookieChanged(changeInfo: {
    cookie: browser.cookies.Cookie;
  }): Promise<void> {
    CookieEvents.pending.add(changeInfo.cookie.domain);
    CookieEvents.burst ??= new Promise<void>((resolve) =>
      setTimeout(resolve, COALESCE_MS),
    ).then(CookieEvents.processPending);
    return CookieEvents.burst;
  }

  private static async processPending(): Promise<void> {
    const domains = CookieEvents.pending;
    CookieEvents.pending = new Set();
    CookieEvents.burst = undefined;
    // Get the current active tab(s)
    const tabQuery = await browser.tabs.query({
      active: true,
      windowType: 'normal',
    });
    const tabsByMainDomain = new Map<string, browser.tabs.Tab[]>();
    for (const tab of tabQuery) {
      // Tabs.id with tabs.TAB_ID_NONE do not host content tabs
      // Tabs.url is always present as we already have the 'tabs' permission.
      // A tab that is still loading is counted once it is complete.
      if (
        tab.id === undefined ||
        tab.id === browser.tabs.TAB_ID_NONE ||
        !tab.url ||
        tab.status !== 'complete'
      )
        continue;
      const mainDomain = extractMainDomain(getHostname(tab.url));
      const tabs = tabsByMainDomain.get(mainDomain);
      if (tabs) tabs.push(tab);
      else tabsByMainDomain.set(mainDomain, [tab]);
    }
    if (tabsByMainDomain.size === 0) return;

    for (const domain of domains) {
      const mainDomain = extractMainDomain(domain);
      const tabs = tabsByMainDomain.get(mainDomain);
      if (!tabs) continue;
      tabsByMainDomain.delete(mainDomain);
      for (const tab of tabs) {
        TabEvents.getAllCookieActions(tab).catch((e) => {
          CookieEvents.debugLog(
            `CookieEvents.processPending: getAllCookieActions failed: ${e}`,
            undefined,
            'warn',
          );
        });
      }
      if (tabsByMainDomain.size === 0) break;
    }
  }

  private static pending = new Set<string>();
  private static burst: Promise<void> | undefined;
}
