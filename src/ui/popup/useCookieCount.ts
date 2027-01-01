// SPDX-License-Identifier: MIT
import { useEffect, useState } from 'react';
import { getCookiesOfTab, prepareCookie } from '../../services/cookies';
import { extractMainDomain, getHostname } from '../../services/domains';
import { logError } from '../../services/log';

type CookieChange = { cookie: browser.cookies.Cookie };

/** The number of cookies of the site in a tab, kept up to date. */
export const useCookieCount = (tab: browser.tabs.Tab): number => {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const site = extractMainDomain(getHostname(tab.url));
    // Many cookies can change at once: one count runs, and one more waits at most.
    let isWaiting = false;
    let running = Promise.resolve();
    const update = async () => {
      isWaiting = false;
      setCount((await getCookiesOfTab(tab)).length);
    };
    const refresh = () => {
      if (isWaiting) return;
      isWaiting = true;
      running = running
        .then(update)
        .catch((e: unknown) => logError('Could not count the cookies', e));
    };
    const onChanged = ({ cookie }: CookieChange) => {
      const isOfSite = site.startsWith('file:')
        ? cookie.domain === ''
        : prepareCookie(cookie).mainDomain === site;
      if (isOfSite) refresh();
    };
    refresh();
    browser.cookies.onChanged.addListener(onChanged);
    return () => browser.cookies.onChanged.removeListener(onChanged);
  }, [tab]);
  return count;
};
