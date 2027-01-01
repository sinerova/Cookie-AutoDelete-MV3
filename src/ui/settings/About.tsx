// SPDX-License-Identifier: MIT
import { useEffect, useState } from 'react';
import { type MessageKey, t } from '../../i18n';
import { isChrome } from '../../services/browser';
import { logFailure } from '../../services/log';
import { IconButton, LARGE } from '../components/Buttons';
import { useAppState } from '../store';
import { WIKI } from './Help';

const UPSTREAM = 'https://github.com/Cookie-AutoDelete/Cookie-AutoDelete';

const OS_NAMES: Record<string, string> = {
  android: 'Android',
  cros: 'Chrome OS',
  fuchsia: 'Fuchsia',
  linux: 'Linux',
  mac: 'Mac OS',
  openbsd: 'Open/FreeBSD',
  win: 'Windows',
};

const STORES = [
  {
    name: 'Google Chrome',
    url: 'https://chrome.google.com/webstore/detail/cookie-autodelete/fhcgjolkccmbidfldomjliifgaodjagh',
  },
  {
    name: 'Microsoft Edge Chromium',
    url: 'https://microsoftedge.microsoft.com/addons/detail/djkjpnciiommncecmdefpdllknjdmmmo',
  },
  {
    name: 'Mozilla Firefox',
    url: 'https://addons.mozilla.org/firefox/addon/cookie-autodelete/',
  },
];

/** What to paste in a bug report about the system. */
const describeSystem = async (): Promise<string> => {
  const { arch, os } = await browser.runtime.getPlatformInfo();
  let details = 'Chrome (Please add version number on paste)';
  if (!isChrome()) {
    const { buildID, name, version } = await browser.runtime.getBrowserInfo();
    details = `${name} ${version} (${buildID})`;
  }
  return [
    `- OS: ${arch} ${OS_NAMES[os] ?? os} (Please add OS version on paste)`,
    `- Browser Info: ${details}`,
    `- CookieAutoDelete Version: ${browser.runtime.getManifest().version}`,
  ].join('\n');
};

/** A text with a button that copies it, and says for a while whether that worked. */
const CopyText = ({
  id,
  rows,
  text,
  title,
}: {
  id: string;
  rows: number;
  text: string;
  title: MessageKey;
}) => {
  const [result, setResult] = useState<'copied' | 'failed'>();
  useEffect(() => {
    if (!result) return undefined;
    const timer = setTimeout(() => setResult(undefined), 5000);
    return () => clearTimeout(timer);
  }, [result]);
  return (
    <>
      <p>{t(title)}</p>
      <textarea
        cols={40}
        id={id}
        readOnly
        rows={rows}
        style={{ resize: 'none' }}
        value={text}
      />
      <br />
      <IconButton
        className="btn-primary"
        icon="copy"
        onClick={() =>
          void navigator.clipboard.writeText(text).then(
            () => setResult('copied'),
            () => setResult('failed'),
          )
        }
        style={LARGE}
        text={t('copyToClipboardText')}
      />{' '}
      {result === 'copied' && (
        <span className="text-success">{t('copySuccessText')}</span>
      )}
      {result === 'failed' && (
        <span className="text-danger">{t('copyFailedText')}</span>
      )}
      <br />
      <br />
    </>
  );
};

export const About = () => {
  const settings = useAppState((state) => state.settings);
  const [system, setSystem] = useState('');
  useEffect(
    () =>
      logFailure(
        describeSystem().then(setSystem),
        'Could not describe the system',
      ),
    [],
  );
  return (
    <div>
      <h1>{t('aboutText')}</h1>
      <h5>
        {t('versionNumberText', 'CAD')}:
        <br />
        <b>{browser.runtime.getManifest().version}</b>
      </h5>
      <a href="https://github.com/sinerova/Cookie-AutoDelete-MV3/issues">
        {t('reportIssuesText')}
      </a>
      <br />
      <br />
      <a href={`${WIKI}/Documentation`}>{t('documentationText')}</a>
      <br />
      <a href={`${WIKI}/FAQ:-Common-Questions-and-Issues`}>{t('faqText')}</a>
      <br />
      <br />
      {STORES.map(({ name, url }) => (
        <div key={name}>
          <a href={url} rel="noreferrer" target="_blank">
            {t('versionText', name)}
          </a>
        </div>
      ))}
      <br />
      <span>{t('contributorsText')}:</span>
      <ul>
        <li>Kenny Do (Creator)</li>
        <li>
          seansfkelley (UI Redesign of Expression Table Settings and Popup)
        </li>
        <li>kennethtran93 (UI bug fixes and then some)</li>
        <li>
          <a href={`${UPSTREAM}/graphs/contributors`}>GitHub Contributors</a>
        </li>
        <li>
          <a href="https://crowdin.com/project/cookie-autodelete">
            Crowdin Contributors
          </a>
        </li>
      </ul>
      <br />
      <h3>{t('debugTitle')}</h3>
      <CopyText
        id="debugInfo"
        rows={3}
        text={system}
        title="copyDebugSystemText"
      />
      <CopyText
        id="debugSettings"
        rows={5}
        text={Object.entries(settings)
          .map(([name, value]) => `- ${name}: ${value}`)
          .join('\n')}
        title="copyDebugSettingText"
      />
    </div>
  );
};
