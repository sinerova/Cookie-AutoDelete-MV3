// SPDX-License-Identifier: MIT

/** What must outlive a suspended background, but not a restart of the browser. */
interface SessionData {
  /** Set once the work at the start of a browser session is done. */
  cadSessionStarted: boolean;
  /** Epoch ms at which the delayed automatic cleanup is due. */
  pendingCleanupAt: number;
  /** Tab id => main domain, to notice when a tab goes to another site. */
  tabToDomain: Record<number, string>;
}

export const getSession = async <K extends keyof SessionData>(
  key: K,
): Promise<SessionData[K] | undefined> => {
  const items = await browser.storage.session.get(key);
  return items[key] as SessionData[K] | undefined;
};

export const setSession = (items: Partial<SessionData>): Promise<void> =>
  browser.storage.session.set(items);

export const removeSession = (key: keyof SessionData): Promise<void> =>
  browser.storage.session.remove(key);
