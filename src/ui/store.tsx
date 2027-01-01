// SPDX-License-Identifier: MIT
import { createContext, use, useSyncExternalStore } from 'react';
import type { RemoteStore } from '../bridge';
import type { Command, State } from '../types';

export const StoreContext = createContext<RemoteStore | undefined>(undefined);

const useStore = (): RemoteStore => {
  const store = use(StoreContext);
  if (!store) throw new Error('There is no store around this component.');
  return store;
};

/** A part of the background's state. Select no new objects, or it renders forever. */
export const useAppState = <T,>(select: (state: State) => T): T => {
  const { getState, subscribe } = useStore();
  return useSyncExternalStore(subscribe, () => select(getState()));
};

/** Sends a command to the background. */
export const useSend = (): ((command: Command) => void) => useStore().send;
