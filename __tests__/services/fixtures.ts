/** The store and the tab that the service specs share. */
import * as Actions from '../../src/redux/Actions';
import { initialState } from '../../src/redux/State';
import createStore from '../../src/redux/Store';
import StoreUser from '../../src/services/StoreUser';
import { SettingID } from '../../src/typings/Enums';
import { ReduxConstants } from '../../src/typings/ReduxConstants';

/** The store that every StoreUser class uses in this spec. */
export const store = createStore(initialState);
StoreUser.init(store);

export const changeSetting = (name: SettingID, value: Setting['value']) =>
  store.dispatch(Actions.updateSetting({ name, value }));

export const resetSettings = () => store.dispatch(Actions.resetSettings());

export const addCache = (key: string, value: unknown) =>
  store.dispatch({
    payload: { [key]: value },
    type: ReduxConstants.ADD_CACHE,
  });

export const sampleTab: browser.tabs.Tab = {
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
