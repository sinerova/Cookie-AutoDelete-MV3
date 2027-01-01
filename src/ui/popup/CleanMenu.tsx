// SPDX-License-Identifier: MIT
import { type MessageKey, t } from '../../i18n';
import { getHostname } from '../../services/domains';
import { logError } from '../../services/log';
import {
  cleanSiteOfTab,
  MANUAL_CLEANUPS,
  type ManualCleanup,
} from '../../services/manualCleanup';
import { useAppState, useSend } from '../store';

/** Shows on the clean buttons whether something was cleaned. */
export const flash = (isCleaned: boolean): void => {
  const buttons = document.getElementById('cleanButtonContainer');
  const name = isCleaned ? 'successAnimated' : 'failureAnimated';
  buttons?.classList.add(name);
  setTimeout(() => buttons?.classList.remove(name), 1500);
};

const isSecondary = (what: ManualCleanup): boolean =>
  what !== 'All' && what !== 'Cookies' && what !== 'LocalStorage';

/** The other ways to clean than the normal cleanup. */
export const CleanMenu = ({
  isOpen,
  tab,
}: {
  isOpen: boolean;
  tab: browser.tabs.Tab;
}) => {
  const settings = useAppState((state) => state.settings);
  const send = useSend();
  const hostname = getHostname(tab.url);
  const clean = (what: ManualCleanup) =>
    void cleanSiteOfTab({ settings }, what, tab)
      .then(flash)
      .catch((e: unknown) => {
        logError(`Could not clean ${what}`, e);
        flash(false);
      });
  const button = 'btn w-100 px-2';
  return (
    <div
      className={`row justify-content-center align-items-center collapse ${isOpen ? 'show' : ''}`}
      id="cleanCollapse"
      role="group"
      style={{
        backgroundColor: 'var(--cad-bar-bg)',
        borderBottom: '1px solid var(--cad-bar-border)',
        padding: '4px 4px 8px 4px',
      }}
    >
      <div className="btn-group-vertical">
        <button
          className={`${button} mt-1 btn-warning`}
          onClick={() => {
            const options = { greyCleanup: false, ignoreOpenTabs: true };
            send({ options, type: 'cleanUp' });
            flash(true);
          }}
          title={t('cookieCleanupIgnoreOpenTabsText')}
          type="button"
        >
          {t('cleanIgnoringOpenTabsText')}
        </button>
        <button
          className={`${button} btn-light text-danger fw-bold`}
          disabled
          type="button"
        >
          {t('cleanupActionsBypass')}
        </button>
        {MANUAL_CLEANUPS.map((what) => {
          const key = `manualCleanSiteData${what}` satisfies MessageKey;
          return (
            <button
              className={`${button} mt-1 ${isSecondary(what) ? 'btn-secondary' : 'btn-primary'}`}
              key={what}
              onClick={() => clean(what)}
              title={t(`${key}Domain`, hostname)}
              type="button"
            >
              {t(key)}
            </button>
          );
        })}
      </div>
    </div>
  );
};
