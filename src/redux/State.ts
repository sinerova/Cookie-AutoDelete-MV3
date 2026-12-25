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

import { SettingID } from '../typings/Enums';

/** The default of every setting. The type makes sure that none is missing. */
const DEFAULTS: Record<SettingID, Setting['value']> = {
  [SettingID.ACTIVE_MODE]: false,
  [SettingID.CLEANUP_CACHE]: false,
  [SettingID.CLEAN_OPEN_TABS_STARTUP]: false,
  [SettingID.CLEAN_EXPIRED]: false,
  [SettingID.CONTEXT_MENUS]: true,
  [SettingID.CONTEXTUAL_IDENTITIES]: false,
  [SettingID.CONTEXTUAL_IDENTITIES_AUTOREMOVE]: true,
  [SettingID.DEBUG_MODE]: false,
  [SettingID.CLEAN_DELAY]: 15,
  [SettingID.CLEAN_DISCARDED]: false,
  [SettingID.CLEAN_DOMAIN_CHANGE]: false,
  [SettingID.ENABLE_GREYLIST]: true,
  [SettingID.ENABLE_NEW_POPUP]: false,
  [SettingID.CLEANUP_INDEXEDDB]: false,
  [SettingID.KEEP_DEFAULT_ICON]: false,
  [SettingID.CLEANUP_LOCALSTORAGE]: false,
  [SettingID.NOTIFY_MANUAL]: true,
  [SettingID.NOTIFY_DURATION]: 3,
  [SettingID.CLEANUP_SERVICEWORKERS]: false,
  [SettingID.NOTIFY_AUTO]: true,
  [SettingID.NUM_COOKIES_ICON]: true,
  [SettingID.SITEDATA_EMPTY_ON_ENABLE]: true,
  [SettingID.SIZE_POPUP]: 16,
  [SettingID.SIZE_SETTING]: 16,
  [SettingID.STAT_LOGGING]: true,
  [SettingID.THEME]: 'auto',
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
