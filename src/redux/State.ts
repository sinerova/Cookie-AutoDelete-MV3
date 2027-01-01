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

import type { SettingID } from '../typings/Enums';

/** The default of every setting. The type makes sure that none is missing. */
const DEFAULTS: Record<SettingID, Setting['value']> = {
  activeMode: false,
  cacheCleanup: false,
  cleanCookiesFromOpenTabsOnStartup: false,
  cleanExpiredCookies: false,
  contextMenus: true,
  contextualIdentities: false,
  contextualIdentitiesAutoRemove: true,
  debugMode: false,
  delayBeforeClean: 15,
  discardedCleanup: false,
  domainChangeCleanup: false,
  enableGreyListCleanup: true,
  enableNewVersionPopup: false,
  indexedDBCleanup: false,
  keepDefaultIcon: false,
  localStorageCleanup: false,
  manualNotifications: true,
  notificationOnScreen: 3,
  serviceWorkersCleanup: false,
  showNotificationAfterCleanup: true,
  showNumOfCookiesInIcon: true,
  siteDataEmptyOnEnable: true,
  sizePopup: 16,
  sizeSetting: 16,
  statLogging: true,
  theme: 'auto',
};

export const initialState: State = {
  lists: {},
  cookieDeletedCounterTotal: 0,
  cookieDeletedCounterSession: 0,
  settings: Object.fromEntries(
    Object.entries(DEFAULTS).map(([name, value]) => [name, { name, value }]),
  ),
  activityLog: [],
  cache: {},
};
