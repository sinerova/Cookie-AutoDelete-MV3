// SPDX-License-Identifier: MIT
import { logFailure } from './services/log';
import type { Store } from './store';
import type { Command, State } from './types';

/**
 * Shares the background's state with the popup and the settings page over a port.
 *
 * - The background sends the full state once, then only the parts that change. The
 *   cleanup log alone can take megabytes.
 * - A page sends commands over the same port.
 * - The background can be suspended, which closes the port. The page then connects
 *   again, which wakes the background, and sends what it kept meanwhile.
 */
export const BRIDGE_PORT = 'cad-store';

const MAX_RETRY_DELAY_MS = 4000;

/** The parts of the state that differ. A change keeps the others identical. */
const changedParts = (state: State, last: State | undefined): Partial<State> =>
  Object.fromEntries(
    Object.entries(state).filter(
      ([part, value]) => !last || value !== last[part as keyof State],
    ),
  );

/**
 * The background's side: returns the onConnect listener. It must be registered at
 * once at start-up, so it waits for the store.
 */
export const createBridge =
  (ready: Promise<Store>, run: (command: Command) => unknown) =>
  (port: browser.runtime.Port): void => {
    let stop: (() => void) | undefined;
    let isClosed = false;
    port.onDisconnect.addListener(() => {
      isClosed = true;
      stop?.();
    });
    port.onMessage.addListener((command) =>
      logFailure(
        ready.then(() => run(command as Command)),
        'Could not run a command',
      ),
    );
    const share = (store: Store) => {
      let last: State | undefined;
      const push = () => {
        const state = store.getState();
        try {
          if (!isClosed) port.postMessage(changedParts(state, last));
          last = state;
        } catch {
          // The port closed just before onDisconnect said so.
          isClosed = true;
          stop?.();
        }
      };
      push();
      if (!isClosed) stop = store.subscribe(push);
    };
    logFailure(ready.then(share), 'Could not share the state');
  };

/** The state in the popup and the settings page. */
export interface RemoteStore {
  getState: () => State;
  send: (command: Command) => void;
  subscribe: Store['subscribe'];
}

/** The page's side. Resolves once the state has arrived. */
export const connectStore = (): Promise<RemoteStore> =>
  new Promise((resolve) => {
    let state: State | undefined;
    let port: browser.runtime.Port | undefined;
    let attempts = 0;
    const listeners = new Set<() => void>();
    const waiting: Command[] = [];

    const send = (command: Command) => {
      try {
        if (port) {
          port.postMessage(command);
          return;
        }
      } catch {
        // The port has just closed.
      }
      waiting.push(command);
    };

    const receive = (parts: Partial<State>) => {
      // The first message of a connection holds every part.
      const next = { ...state, ...parts } as State;
      state = next;
      attempts = 0;
      resolve({
        getState: () => state ?? next,
        send,
        subscribe: (listener) => {
          listeners.add(listener);
          return () => void listeners.delete(listener);
        },
      });
      for (const listener of listeners) listener();
    };

    const connect = () => {
      let opened: browser.runtime.Port;
      try {
        opened = browser.runtime.connect({ name: BRIDGE_PORT });
      } catch {
        // The extension was reloaded or updated: this page can no longer reach it.
        return;
      }
      port = opened;
      opened.onMessage.addListener((parts) => receive(parts));
      opened.onDisconnect.addListener(() => {
        if (port === opened) port = undefined;
        setTimeout(connect, Math.min(250 * 2 ** attempts, MAX_RETRY_DELAY_MS));
        attempts += 1;
      });
      waiting.splice(0).forEach(send);
    };

    connect();
  });
