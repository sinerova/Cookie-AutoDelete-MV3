// SPDX-License-Identifier: MIT
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { connectStore } from '../bridge';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StoreContext } from './store';
import { followTheme, initTheme } from './theme';

/** Shows a page once the background has sent its state. */
export const showPage = async (
  page: ReactNode | Promise<ReactNode>,
): Promise<void> => {
  initTheme();
  const [store, content] = await Promise.all([connectStore(), page]);
  followTheme(store);
  const root = document.createElement('div');
  document.body.append(root);
  createRoot(root).render(
    <StoreContext value={store}>
      <ErrorBoundary>{content}</ErrorBoundary>
    </StoreContext>,
  );
};
