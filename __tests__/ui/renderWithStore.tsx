/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */

/**
 * Renders UI components against a real reducer, the way the popup and settings
 * pages see the background's store. Importing this file also installs browser
 * mock defaults and fails any test that logs console.error.
 */
import { render, waitFor } from '@testing-library/react';
import type * as React from 'react';
import { Provider } from 'react-redux';
import { applyMiddleware, legacy_createStore, Middleware } from 'redux';
import reducer from '../../src/redux/Reducers';
import { initialState } from '../../src/redux/State';
import { actions } from '../../src/redux/Store';
import { browserName, SettingID } from '../../src/typings/Enums';

export const CHROME: CacheMap = {
  browserDetect: browserName.Chrome,
  platformOs: 'linux',
};
export const FIREFOX: CacheMap = {
  browserDetect: browserName.Firefox,
  platformOs: 'linux',
};
export const ANDROID: CacheMap = {
  browserDetect: browserName.Firefox,
  platformOs: 'android',
};

/** A runtime port; `send` and `close` act as the background's end. */
export interface FakePort {
  name: string;
  disconnect: jest.Mock;
  postMessage: jest.Mock;
  send: (msg: unknown) => void;
  close: () => void;
}

/** Every port the UI opened in the current test, oldest first. */
export const ports: FakePort[] = [];

const createPort = ({ name }: { name: string }): FakePort => {
  const onMessage: ((msg: unknown) => void)[] = [];
  const onDisconnect: (() => void)[] = [];
  const port = {
    name,
    disconnect: jest.fn(),
    postMessage: jest.fn(),
    onMessage: {
      addListener: (fn: (msg: unknown) => void) => onMessage.push(fn),
    },
    onDisconnect: { addListener: (fn: () => void) => onDisconnect.push(fn) },
    send: (msg: unknown) => onMessage.forEach((fn) => fn(msg)),
    close: () => onDisconnect.forEach((fn) => fn()),
  };
  ports.push(port);
  return port;
};

beforeEach(() => {
  ports.length = 0;
  // Substitutions may be one string or a list, as in the WebExtensions API.
  global.browser.i18n.getMessage.mockImplementation(
    (key: string, args?: string | string[]) => {
      const list = args === undefined ? [] : [args].flat();
      return list.length ? `${key}:${list.join('|')}` : key;
    },
  );
  global.browser.runtime.getManifest.mockReturnValue({ version: '4.1.2' });
  global.browser.permissions.contains.mockResolvedValue(true);
  global.browser.cookies.getAll.mockResolvedValue([]);
  global.browser.contextualIdentities.query.mockResolvedValue([]);
  global.browser.runtime.connect.mockImplementation(createPort);
});

afterEach(() => {
  expect(global.console.error).not.toHaveBeenCalled();
});

/** The UI may only dispatch plain actions that the background accepts (Store.ts). */
const assertBridgeAction: Middleware = () => (next) => (action) => {
  const { type } = (action ?? {}) as { type?: string };
  if (
    Object.getPrototypeOf(action) !== Object.prototype ||
    !Object.hasOwn(actions, type ?? '')
  ) {
    throw new Error(`The background does not accept ${String(type)}`);
  }
  return next(action);
};

/**
 * Waits until a mock has been called. A call does not change the page, so
 * waitFor would only notice it at its next check, 50 ms later by default.
 */
export const waitForCall = (check: () => void): Promise<void> =>
  waitFor(check, { interval: 1 });

interface Options {
  state?: Partial<State>;
  /** Setting values that differ from initialState. */
  settings?: Partial<Record<SettingID, Setting['value']>>;
}

export const renderWithStore = (
  ui: React.ReactElement,
  { state, settings = {} }: Options = {},
) => {
  const initial: State = {
    ...initialState,
    cache: FIREFOX,
    ...state,
    settings: {
      ...initialState.settings,
      ...state?.settings,
      ...Object.fromEntries(
        Object.entries(settings).map(([name, value]) => [
          name,
          { name, value },
        ]),
      ),
    },
  };
  const store = legacy_createStore(
    reducer,
    initial as never,
    applyMiddleware(assertBridgeAction),
  );
  // Spied before rendering, so connect() hands components the spy.
  const dispatch = jest.spyOn(store, 'dispatch');
  return {
    ...render(<Provider store={store}>{ui}</Provider>),
    store,
    dispatch,
  };
};
