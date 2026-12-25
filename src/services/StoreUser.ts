/* istanbul ignore file: Redux init. */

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
import { Store } from 'redux';
import { ThunkDispatch } from 'redux-thunk';
import { SettingID } from '../typings/Enums';
import { ReduxAction } from '../typings/ReduxConstants';
import { debugLog, getSetting } from './Libs';

/** The background store: Redux with thunk middleware, so thunks can be dispatched. */
export type AppStore = Store<State, ReduxAction> & {
  dispatch: ThunkDispatch<State, null, ReduxAction>;
};

export default class StoreUser {
  public static init(store: Store<State, ReduxAction>): void {
    StoreUser.store = store as AppStore;
  }
  protected static store: AppStore;

  /** debugLog() of Libs.ts, for the current debug mode setting. */
  protected static debugLog(
    msg: string,
    data?: () => unknown,
    type?: CADLogItem['type'],
  ): void {
    debugLog(
      getSetting(StoreUser.store.getState(), SettingID.DEBUG_MODE) as boolean,
      msg,
      data,
      type,
    );
  }
}
