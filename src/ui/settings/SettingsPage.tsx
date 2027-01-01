// SPDX-License-Identifier: MIT
import { type ReactNode, useLayoutEffect, useState } from 'react';
import { type MessageKey, t } from '../../i18n';
import { ActivityTable } from '../components/ActivityTable';
import { IconButton } from '../components/Buttons';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { HostPermissionBanner } from '../components/HostPermissionBanner';
import { Icon } from '../components/Icon';
import { useAppState, useSend } from '../store';
import { About } from './About';
import { Expressions } from './Expressions';
import { Settings } from './Settings';
import { Welcome } from './Welcome';

const CleanupLog = () => {
  const send = useSend();
  return (
    <div>
      <h1>{t('cleanupLogText')}</h1>
      <div
        className="d-flex justify-content-end"
        style={{ marginBottom: '10px' }}
      >
        <IconButton
          className="btn-warning"
          icon="trash"
          onClick={() => send({ type: 'clearActivities' })}
          text={t('clearLogsText')}
        />
      </div>
      <ActivityTable />
    </div>
  );
};

interface Page {
  content: ReactNode;
  /** Also its name in the URL: settings.html#tabAbout. */
  id: string;
  title: MessageKey;
}

const WELCOME: Page = {
  content: <Welcome />,
  id: 'tabWelcome',
  title: 'welcomeText',
};
const PAGES: Page[] = [
  WELCOME,
  { content: <Settings />, id: 'tabSettings', title: 'settingsText' },
  {
    content: <Expressions />,
    id: 'tabExpressionList',
    title: 'expressionListText',
  },
  { content: <CleanupLog />, id: 'tabCleanupLog', title: 'cleanupLogText' },
  { content: <About />, id: 'tabAbout', title: 'aboutText' },
];

const SideBar = ({
  current,
  onOpen,
}: {
  current: Page;
  onOpen: (page: Page) => void;
}) => (
  <div>
    <div
      className="menu-link"
      id="menuLink"
      onClick={() =>
        document.getElementById('layout')?.classList.toggle('active')
      }
    >
      <Icon icon="bars" size="lg" style={{ color: 'white' }} />
      <br />
      <div className="menuLinkText">{t('menuText')}</div>
    </div>
    <div className="menu" id="menu">
      <div className="pure-menu nav flex-column">
        <div className="sidebar-version">
          {t('versionNumberText', 'CAD')}
          <br />
          <b>{browser.runtime.getManifest().version}</b>
        </div>
        {PAGES.map((page) => (
          <div
            className={`pure-menu-item ${page === current ? 'pure-menu-selected' : ''}`}
            id={page.id}
            key={page.id}
            onClick={() => onOpen(page)}
          >
            <span>{t(page.title)}</span>
          </div>
        ))}
        <br />
        <a
          className="pure-menu-item"
          href="https://liberapay.com/CAD_Developers/"
          rel="noreferrer"
          target="_blank"
        >
          <span>{t('contributeText')}</span>
        </a>
      </div>
    </div>
  </div>
);

export const SettingsPage = () => {
  const size = useAppState((state) => state.settings.sizeSetting);
  const [current, setCurrent] = useState(
    () => PAGES.find(({ id }) => `#${id}` === window.location.hash) ?? WELCOME,
  );
  useLayoutEffect(() => {
    document.documentElement.style.fontSize = `${size}px`;
  }, [size]);
  return (
    <div className="layout" id="layout">
      <SideBar
        current={current}
        onOpen={(page) => {
          setCurrent(page);
          // A reload stays on the page, and Back leaves the settings.
          window.history.replaceState(null, '', `#${page.id}`);
        }}
      />
      <div className="container">
        <HostPermissionBanner />
        <ErrorBoundary key={current.id}>{current.content}</ErrorBoundary>
      </div>
    </div>
  );
};
