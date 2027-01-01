// SPDX-License-Identifier: MIT

/** Chrome and the browsers built on it. Everything else is Firefox. */
export const isChrome = (): boolean =>
  browser.runtime.getURL('').startsWith('chrome-extension:');

/** Has no site data cleanup, containers, context menus or icon badge. */
export const isFirefoxAndroid = (os: string | undefined): boolean =>
  os === 'android' && !isChrome();
