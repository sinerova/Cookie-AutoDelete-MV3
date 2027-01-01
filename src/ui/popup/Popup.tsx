// SPDX-License-Identifier: MIT
import { useLayoutEffect, useMemo, useState } from 'react';
import { t } from '../../i18n';
import { isChrome, isFirefoxAndroid } from '../../services/browser';
import { getTabStoreId } from '../../services/cookies';
import {
  extractMainDomain,
  getHostname,
  isIP,
  localFileToRegex,
} from '../../services/domains';
import { getListId } from '../../services/lists';
import { allMatches } from '../../services/matcher';
import type { ListType } from '../../types';
import { ActivityTable } from '../components/ActivityTable';
import { IconButton } from '../components/Buttons';
import { ExpressionTable } from '../components/ExpressionTable';
import { HostPermissionBanner } from '../components/HostPermissionBanner';
import { useAppState, useSend } from '../store';
import { CleanMenu, flash } from './CleanMenu';
import { useCookieCount } from './useCookieCount';

type Tab = browser.tabs.Tab;

const BAR = { backgroundColor: 'var(--cad-bar-bg)' };
const BAR_END = { ...BAR, borderBottom: '1px solid var(--cad-bar-border)' };

/** The expressions to offer for a site: its domain, and itself with and without subdomains. */
const getSuggestions = (hostname: string): string[] => {
  const mainDomain = extractMainDomain(hostname);
  return [
    ...(hostname === mainDomain ? [] : [`*.${mainDomain}`]),
    ...(hostname === '' ? [] : [hostname]),
    ...(hostname === '' || hostname.startsWith('file:') || isIP(hostname)
      ? []
      : [`*.${hostname}`]),
  ];
};

const Toolbar = ({
  isMenuOpen,
  onToggleMenu,
  tab,
}: {
  isMenuOpen: boolean;
  onToggleMenu: () => void;
  tab: Tab;
}) => {
  const os = useAppState((state) => state.os);
  const { activeMode, showNotificationAfterCleanup: isNotifying } = useAppState(
    (state) => state.settings,
  );
  const send = useSend();
  return (
    <div
      className="row justify-content-center align-items-center p-1"
      style={BAR_END}
    >
      <IconButton
        className={activeMode ? 'btn-success m-1' : 'btn-danger m-1'}
        icon="power-off"
        onClick={() => {
          const settings = { activeMode: !activeMode };
          send({ settings, type: 'updateSettings' });
        }}
        text={t(
          activeMode ? 'autoDeleteEnabledText' : 'autoDeleteDisabledText',
        )}
        title={t(activeMode ? 'disableAutoDeleteText' : 'enableAutoDeleteText')}
      />
      <IconButton
        className={isNotifying ? 'btn-success m-1' : 'btn-danger m-1'}
        icon={isNotifying ? 'bell' : 'bell-slash'}
        onClick={() => {
          const settings = { showNotificationAfterCleanup: !isNotifying };
          send({ settings, type: 'updateSettings' });
        }}
        text={t(
          isNotifying ? 'notificationEnabledText' : 'notificationDisabledText',
        )}
        title={t('toggleNotificationText')}
      />
      <div className="btn-group m-1" id="cleanButtonContainer" role="group">
        <IconButton
          className="btn-warning"
          icon="eraser"
          onClick={() => {
            const options = { greyCleanup: false, ignoreOpenTabs: false };
            send({ options, type: 'cleanUp' });
            flash(true);
          }}
          text={t('cleanText')}
          title={t('cookieCleanupText')}
        />
        <button
          aria-controls="cleanCollapse"
          aria-expanded={isMenuOpen}
          className="btn btn-warning dropdown-toggle dropdown-toggle-split"
          onClick={(e) => {
            // Any other click closes the menu.
            e.stopPropagation();
            onToggleMenu();
          }}
          style={{
            borderLeftColor: 'rgb(176, 132, 0)',
            transform: 'translate3d(-3px, 0px, 0px)',
          }}
          type="button"
        >
          <span className="visually-hidden">
            {t('dropdownAdditionalCleaningOptions')}
          </span>
        </button>
      </div>
      <IconButton
        className="btn-info m-1"
        icon="gear"
        onClick={() => {
          const { cookieStoreId, index } = tab;
          void browser.tabs.create({
            ...(!isChrome() && !isFirefoxAndroid(os) && { cookieStoreId }),
            index: index + 1,
            url: '/settings/settings.html#tabSettings',
          });
          window.close();
        }}
        text={t('preferencesText')}
      />
    </div>
  );
};

const SiteHeader = ({ listId, tab }: { listId: string; tab: Tab }) => {
  const container = useAppState((state) => state.containerNames[listId]);
  const cookieCount = useCookieCount(tab);
  const hostname = getHostname(tab.url);
  return (
    <div className="row g-0 align-items-center" style={{ margin: '8px 0' }}>
      {tab.favIconUrl && !tab.favIconUrl.startsWith('chrome:') && (
        <img
          alt="favIcon"
          src={tab.favIconUrl}
          style={{ height: '20px', marginRight: '7px', width: '20px' }}
        />
      )}
      <div className="col" style={{ fontSize: '1.25em' }}>
        {container === undefined ? hostname : `${hostname} (${container})`}
      </div>
      <div className="col-3 text-center" style={{ fontSize: '1.1em' }}>
        {t('popupCookieCountText')}:&nbsp;
        <b id="CADCookieCount">{cookieCount}</b>
      </div>
    </div>
  );
};

/** One row per expression that can be added for the site. */
const Suggestions = ({
  hostname,
  storeId,
}: {
  hostname: string;
  storeId: string;
}) => {
  const send = useSend();
  const add = (site: string, listType: ListType) => {
    const expression = localFileToRegex(site);
    send({
      expressions: [{ expression, listType, storeId }],
      type: 'addExpressions',
    });
  };
  return getSuggestions(hostname).map((site) => (
    <div
      className="row align-items-center"
      key={site}
      style={{ margin: '8px 0' }}
    >
      <div style={{ flex: 1 }}>{site}</div>
      <div className="btn-group" style={{ marginLeft: '8px' }}>
        <IconButton
          className="btn-secondary"
          icon="plus"
          onClick={() => add(site, 'GREY')}
          text={t('greyListWordText')}
          title={t('toGreyListText')}
        />
        <IconButton
          className="btn-primary"
          icon="plus"
          onClick={() => add(site, 'WHITE')}
          text={t('whiteListWordText')}
          title={t('toWhiteListText')}
        />
      </div>
    </div>
  ));
};

/** The popup lives for one tab. */
export const Popup = ({ tab }: { tab: Tab }) => {
  const hostname = getHostname(tab.url);
  const listId = useAppState((state) => getListId(state, getTabStoreId(tab)));
  const rules = useAppState((state) => state.lists[listId]);
  const size = useAppState((state) => state.settings.sizePopup);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const matches = useMemo(
    () => allMatches(rules ?? [], hostname),
    [hostname, rules],
  );
  useLayoutEffect(() => {
    const { style } = document.documentElement;
    style.fontSize = `${size}px`;
    // Chrome makes the popup too narrow without it.
    if (isChrome()) style.minWidth = `${430 + (size - 10) * 35}px`;
  }, [size]);
  return (
    <div
      className="container-fluid overflow-auto"
      id="cadPopup"
      onClick={() => setIsMenuOpen(false)}
    >
      <HostPermissionBanner />
      <div
        className="row pt-2 justify-content-center align-items-center"
        style={BAR}
      >
        <span>{t('extensionName')}</span>
        &nbsp;
        <b>{browser.runtime.getManifest().version}</b>
      </div>
      <Toolbar
        isMenuOpen={isMenuOpen}
        onToggleMenu={() => setIsMenuOpen(!isMenuOpen)}
        tab={tab}
      />
      <CleanMenu isOpen={isMenuOpen} tab={tab} />
      <SiteHeader listId={listId} tab={tab} />
      <Suggestions hostname={hostname} storeId={listId} />
      <div className="row" style={{ margin: '8px 0' }}>
        {matches.length > 0 ? (
          <ExpressionTable
            rules={matches}
            title={t('matchedDomainExpressionText')}
          />
        ) : (
          <div className="w-100">
            <div className="alert alert-primary mb-0" role="alert">
              <i>{t('noRulesText')}</i>
            </div>
          </div>
        )}
      </div>
      <ActivityTable limit={3} />
    </div>
  );
};
