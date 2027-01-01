// SPDX-License-Identifier: MIT
import { reduce } from './state';
import type { Change, State } from './types';

export interface Store {
  dispatch: (change: Change) => void;
  getState: () => State;
  /** Returns a function that stops the listener. */
  subscribe: (listener: () => void) => () => void;
}

export const createStore = (initial: State): Store => {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    dispatch: (change) => {
      const next = reduce(state, change);
      if (next === state) return;
      state = next;
      for (const listener of listeners) listener();
    },
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
};

/** The store of the background, for code that runs after it was restored. */
export let store: Store;

export const initStore = (state: State): Store => {
  store = createStore(state);
  return store;
};
