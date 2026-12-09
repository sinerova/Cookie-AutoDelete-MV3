/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */

import { cadLog, extractMainDomain, trimDot } from './Libs';

export const POPUP_PORT_PREFIX = 'popupCAD_';

// Open popup ports. They die with the background, and the popup reconnects.
const ports: browser.runtime.Port[] = [];

const removePort = (port: browser.runtime.Port): void => {
  const i = ports.indexOf(port);
  if (i !== -1) ports.splice(i, 1);
};

const safePostMessage = (
  port: browser.runtime.Port,
  message: unknown,
): void => {
  try {
    port.postMessage(message);
  } catch {
    removePort(port);
  }
};

const matchesDomainBoundary = (hostname: string, domain: string): boolean => {
  const clean = trimDot(domain).toLowerCase();
  if (!clean) return false;
  const host = hostname.toLowerCase();
  return host === clean || host.endsWith(`.${clean}`);
};

const extractPortHostname = (portName: string): string => {
  const rest = portName.slice(POPUP_PORT_PREFIX.length);
  const lastComma = rest.lastIndexOf(',');
  return lastComma === -1 ? rest : rest.slice(0, lastComma);
};

/**
 * A popup connects with a port named popupCAD_<hostname>,<storeId> so the
 * background can tell it when cookies of that site change.
 */
export const onPopupConnect = (port: browser.runtime.Port): void => {
  if (!port.name.startsWith(POPUP_PORT_PREFIX)) return;
  port.onMessage.addListener((m) => {
    cadLog(
      {
        msg: 'Received unexpected message from CAD Popup',
        type: 'warn',
        x: JSON.stringify(m),
      },
      true,
    );
  });
  port.onDisconnect.addListener(() => removePort(port));
  ports.push(port);
  safePostMessage(port, { cookieUpdated: true });
};

export const notifyPopups = (changeInfo: {
  cookie: browser.cookies.Cookie;
}): void => {
  if (ports.length === 0) return;
  const cookieDomain = changeInfo.cookie.domain;
  const mainDomain = extractMainDomain(cookieDomain);
  // Copy array in case safePostMessage removes a disconnected port.
  [...ports].forEach((p) => {
    const hostname = extractPortHostname(p.name);
    if (!cookieDomain) {
      if (hostname.startsWith('file:')) {
        safePostMessage(p, { cookieUpdated: true });
      }
      return;
    }
    if (
      matchesDomainBoundary(hostname, cookieDomain) ||
      matchesDomainBoundary(hostname, mainDomain)
    ) {
      safePostMessage(p, { cookieUpdated: true });
    }
  });
};
