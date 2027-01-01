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

export type SettingID =
  | 'activeMode'
  | 'delayBeforeClean'
  | 'discardedCleanup'
  | 'domainChangeCleanup'
  | 'cleanExpiredCookies'
  | 'cleanCookiesFromOpenTabsOnStartup'
  | 'cacheCleanup'
  | 'indexedDBCleanup'
  | 'localStorageCleanup'
  | 'serviceWorkersCleanup'
  | 'contextMenus'
  | 'contextualIdentities'
  | 'contextualIdentitiesAutoRemove'
  | 'debugMode'
  | 'enableGreyListCleanup'
  | 'enableNewVersionPopup'
  | 'keepDefaultIcon'
  | 'showNotificationAfterCleanup'
  | 'manualNotifications'
  | 'notificationOnScreen'
  | 'showNumOfCookiesInIcon'
  | 'siteDataEmptyOnEnable'
  | 'sizePopup'
  | 'sizeSetting'
  | 'statLogging'
  | 'theme';

export type ListType = 'WHITE' | 'GREY';

export type SiteDataType =
  'Cache' | 'IndexedDB' | 'LocalStorage' | 'ServiceWorkers';

export type browserName = 'Firefox' | 'Chrome' | 'UnknownBrowser';

export type ReasonKeep = 'reasonKeepOpenTab' | 'reasonKeep';

export type ReasonClean =
  | 'reasonCleanStartupNoList'
  | 'reasonCleanGreyList'
  | 'reasonCleanNoList'
  | 'reasonCleanCookieName'
  | 'reasonCleanCookieExpired'
  | 'reasonCleanCookieExpiredRestart'
  | 'reasonCADSiteDataCookie'
  | 'reasonCADSiteDataCookieRestart';
