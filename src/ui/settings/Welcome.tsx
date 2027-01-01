// SPDX-License-Identifier: MIT
import { Fragment } from 'react';
import { t } from '../../i18n';
import { IconButton } from '../components/Buttons';
import { useAppState, useSend } from '../store';
import { WIKI } from './Help';
import { releases } from './ReleaseNotes.json';

export const Welcome = () => {
  const session = useAppState((state) => state.cookieDeletedCounterSession);
  const total = useAppState((state) => state.cookieDeletedCounterTotal);
  const send = useSend();
  return (
    <div>
      <h1>{t('welcomeText')}</h1>
      <p>
        {t(
          'welcomeMessage',
          t('extensionName'),
          String(session),
          String(total),
        )}
        <IconButton
          className="btn-warning"
          icon="trash"
          onClick={() => send({ type: 'resetCounters' })}
          text={t('resetCookieCounterText')}
        />
      </p>
      <a href={`${WIKI}/Documentation`}>{t('documentationText')}</a>
      <br />
      <a href={`${WIKI}/FAQ:-Common-Questions-and-Issues`}>{t('faqText')}</a>
      <hr />
      <h2>{t('releaseNotesText')}</h2>
      <div className="row">
        <div className="col">
          {releases.slice(0, 5).map(({ notes, version }) => (
            <Fragment key={version}>
              <b style={{ marginLeft: '10px' }}>{version}</b>
              <ul>
                {notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </Fragment>
          ))}
        </div>
      </div>
      <p>
        {t('oldReleasesText')}{' '}
        <a
          href="https://github.com/sinerova/Cookie-AutoDelete-MV3/releases"
          rel="noreferrer"
          target="_blank"
        >
          GitHub
        </a>
      </p>
    </div>
  );
};
