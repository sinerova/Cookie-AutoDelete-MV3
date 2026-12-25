/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */

/**
 * Shares the background's Redux store with the popup and settings pages over
 * a runtime port (a replacement for the vendored redux-webext).
 *
 * - The background pushes the full state once, then only the parts that change.
 *   The cleanup log alone can take megabytes, and is copied with every push.
 * - The UI sends actions over the same port; the background maps an action
 *   type to the action creator registered in Store.ts and dispatches that.
 * - The background can be suspended in Manifest V3, which closes the port. The
 *   UI reconnects (waking the background) and queues actions until then.
 */
import type { Store } from 'redux';
import type { ReduxAction } from '../typings/ReduxConstants';

export const CONNECTION_NAME = 'cad-store';

export type BridgeAction = { type: string; payload?: unknown };
type ToBackground = { type: 'dispatch'; action: BridgeAction };
type ToUI = { type: 'state'; data: Partial<State> };
type ActionCreators = { [type: string]: (payload: any) => unknown };
type AppStore = Store<State, ReduxAction>;

/** The top-level parts of the state that differ. Reducers keep the others identical. */
const changedParts = (state: State, last: State | undefined): Partial<State> =>
  last
    ? Object.fromEntries(
        Object.entries(state).filter(
          ([part, value]) => value !== last[part as keyof State],
        ),
      )
    : state;

/** Dispatches the action creator registered for an action sent by the UI. */
export const dispatchFromUI = (
  store: AppStore,
  actions: ActionCreators,
  action: BridgeAction,
): void => {
  const { type, ...rest } = action;
  const creator = actions[type];
  if (!creator) {
    // eslint-disable-next-line no-console
    console.error(`Background actions do not contain an action for "${type}"`);
    return;
  }
  // Actions without any data are called without a payload; a missing payload
  // on an action that has other data becomes an empty object (redux-webext behavior).
  const payload =
    Object.keys(rest).length > 0
      ? rest.payload === undefined
        ? {}
        : rest.payload
      : undefined;
  // A thunk returns a promise: report its failure instead of leaving it unhandled.
  Promise.resolve(store.dispatch(creator(payload) as ReduxAction)).catch(
    (e) => {
      // eslint-disable-next-line no-console
      console.error(`Background action "${type}" failed`, e);
    },
  );
};

/**
 * Background side. Returns the onConnect handler. Register it synchronously at
 * start-up; it waits for the store, so no message or connection is missed.
 */
export const createBridgeServer =
  (ready: Promise<AppStore>, actions: ActionCreators) =>
  (port: browser.runtime.Port): void => {
    if (port.name !== CONNECTION_NAME) return;
    let closed = false;
    let unsubscribe: (() => void) | undefined;
    let last: State | undefined;

    const push = (store: AppStore) => {
      if (closed) return;
      const state = store.getState();
      if (state === last) return;
      const data = changedParts(state, last);
      last = state;
      try {
        port.postMessage({ type: 'state', data } satisfies ToUI);
      } catch {
        // The port closed just before onDisconnect fired.
        closed = true;
        unsubscribe?.();
        unsubscribe = undefined;
      }
    };

    port.onMessage.addListener((raw) => {
      const msg = raw as ToBackground;
      if (msg?.type !== 'dispatch') return;
      ready
        .then((store) => dispatchFromUI(store, actions, msg.action))
        .catch((e) => {
          // eslint-disable-next-line no-console
          console.error('StoreBridge failed to dispatch UI action', e);
        });
    });
    port.onDisconnect.addListener(() => {
      closed = true;
      unsubscribe?.();
      unsubscribe = undefined;
    });
    ready
      .then((store) => {
        if (closed) return;
        push(store);
        unsubscribe = store.subscribe(() => push(store));
      })
      .catch((e) => {
        // eslint-disable-next-line no-console
        console.error('StoreBridge failed to attach to store', e);
      });
  };

export interface UIStore {
  dispatch: (action: BridgeAction) => BridgeAction;
  getState: () => State;
  subscribe: (listener: () => void) => () => void;
}

const MAX_BACKOFF_MS = 4000;

/**
 * UI side. Resolves with a Redux-like store once the first state arrived.
 */
export const createUIStore = (): Promise<UIStore> =>
  new Promise((resolve) => {
    let state: State | undefined;
    let port: browser.runtime.Port | undefined;
    let attempts = 0;
    let resolved = false;
    const listeners = new Set<() => void>();
    const queue: ToBackground[] = [];

    const send = (message: ToBackground) => {
      if (port) {
        try {
          port.postMessage(message);
          return;
        } catch {
          // The port closed under us; fall through and queue for reconnect.
        }
      }
      queue.push(message);
    };

    const store: UIStore = {
      dispatch: (action) => {
        send({ type: 'dispatch', action });
        return action;
      },
      getState: () => state as State,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    };

    const connect = () => {
      let current: browser.runtime.Port;
      try {
        current = browser.runtime.connect({ name: CONNECTION_NAME });
      } catch {
        // The extension was reloaded or updated; this page can no longer reach it.
        return;
      }
      port = current;
      current.onMessage.addListener((raw) => {
        const msg = raw as ToUI;
        if (msg?.type !== 'state') return;
        // The first message of a connection holds every part.
        state = { ...state, ...msg.data } as State;
        attempts = 0;
        if (!resolved) {
          resolved = true;
          resolve(store);
        }
        listeners.forEach((listener) => listener());
      });
      current.onDisconnect.addListener(() => {
        if (port === current) port = undefined;
        const delay = Math.min(250 * 2 ** attempts, MAX_BACKOFF_MS);
        attempts += 1;
        setTimeout(connect, delay);
      });
      queue.splice(0).forEach(send);
    };

    connect();
  });
