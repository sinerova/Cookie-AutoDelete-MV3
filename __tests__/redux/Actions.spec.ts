/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */
import { validateSettings } from '../../src/redux/Actions';
import { initialState } from '../../src/redux/State';
import createStore from '../../src/redux/Store';
import { browserName, SettingID } from '../../src/typings/Enums';

const settingsAfterValidation = (
  changes: { [id: string]: Setting['value'] },
  cache: CacheMap = {},
) => {
  const settings = { ...initialState.settings };
  for (const [name, value] of Object.entries(changes)) {
    settings[name] = { ...settings[name], value };
  }
  const store = createStore({ ...initialState, cache, settings });
  store.dispatch(validateSettings());
  return store.getState().settings;
};

describe('validateSettings', () => {
  it.each([
    [0, 1],
    [-5, 1],
    [9_999_999, 2_147_483],
    [15, 15],
    ['not a number', initialState.settings[SettingID.CLEAN_DELAY].value],
  ])('should keep a clean delay of %p as %p', (delay, expected) => {
    const settings = settingsAfterValidation({
      [SettingID.CLEAN_DELAY]: delay,
    });
    expect(settings[SettingID.CLEAN_DELAY].value).toBe(expected);
  });

  it('should add a missing setting with its default', () => {
    const settings = { ...initialState.settings };
    delete (settings as { [id: string]: Setting })[SettingID.DEBUG_MODE];
    const store = createStore({ ...initialState, settings });
    store.dispatch(validateSettings());
    expect(store.getState().settings[SettingID.DEBUG_MODE]).toEqual(
      initialState.settings[SettingID.DEBUG_MODE],
    );
  });

  it('should turn off settings that cannot work in Chrome', () => {
    const settings = settingsAfterValidation(
      {
        [SettingID.CONTEXTUAL_IDENTITIES]: true,
        [SettingID.CLEANUP_PLUGINDATA]: true,
        [SettingID.CONTEXT_MENUS]: true,
      },
      { browserDetect: browserName.Chrome },
    );
    expect(settings[SettingID.CONTEXTUAL_IDENTITIES].value).toBe(false);
    expect(settings[SettingID.CLEANUP_PLUGINDATA].value).toBe(false);
    expect(settings[SettingID.CONTEXT_MENUS].value).toBe(true);
  });

  it('should turn off settings that cannot work in Firefox for Android', () => {
    const settings = settingsAfterValidation(
      {
        [SettingID.CONTEXT_MENUS]: true,
        [SettingID.CONTEXTUAL_IDENTITIES]: true,
        [SettingID.NUM_COOKIES_ICON]: true,
      },
      { browserDetect: browserName.Firefox, platformOs: 'android' },
    );
    expect(settings[SettingID.CONTEXT_MENUS].value).toBe(false);
    expect(settings[SettingID.CONTEXTUAL_IDENTITIES].value).toBe(false);
    expect(settings[SettingID.NUM_COOKIES_ICON].value).toBe(false);
  });
});
