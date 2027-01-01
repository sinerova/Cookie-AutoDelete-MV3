// SPDX-License-Identifier: MIT
import type messages from '../extension/_locales/en/messages.json';

export type MessageKey = keyof typeof messages;

/** A text in the language of the browser. */
export const t = (key: MessageKey, ...args: string[]): string =>
  browser.i18n.getMessage(key, args);
