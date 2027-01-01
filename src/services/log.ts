// SPDX-License-Identifier: MIT
import type { State } from '../types';

/** Hides cookie values, and shows an Error, which would print as {}. */
function forLog(this: unknown, key: string, value: unknown): unknown {
  if (value instanceof Error) return value.stack ?? String(value);
  const isCookie =
    typeof this === 'object' && this !== null && 'domain' in this;
  return key === 'value' && isCookie ? '***' : value;
}

// The settings page tells people to filter the console by "CAD_".
const write = (type: 'debug' | 'error', msg: string, data: unknown): void => {
  const { version } = browser.runtime.getManifest();
  const text = data === undefined ? '' : JSON.stringify(data, forLog, 2);
  // eslint-disable-next-line no-console -- the one place that logs
  console[type](`CAD_${version} - ${type} - ${msg}\n${text}`);
};

/** In debug mode only. The data is a function, so it costs nothing otherwise. */
export const debugLog = (
  { settings }: Pick<State, 'settings'>,
  msg: string,
  data?: () => unknown,
): void => {
  if (settings.debugMode) write('debug', msg, data?.());
};

export const logError = (msg: string, error: unknown): void => {
  write('error', msg, error);
};

/** For work that nothing waits for. */
export const logFailure = (work: Promise<unknown>, msg: string): void => {
  work.catch((e: unknown) => logError(msg, e));
};
