// SPDX-License-Identifier: MIT
import { memo, useMemo, useState } from 'react';
import { t } from '../../i18n';
import { restoreCookie } from '../../services/cookies';
import { logError } from '../../services/log';
import { notifyError } from '../../services/notifications';
import { SITE_DATA_TYPES, siteDataText } from '../../services/siteData';
import type { ActivityLog, CleanedCookie } from '../../types';
import { useAppState, useSend } from '../store';
import { IconButton } from './Buttons';

/** Why a cookie was cleaned. */
export const describeReason = ({
  cookie,
  expression,
  reason,
}: CleanedCookie): string => {
  const rule = expression?.expression ?? '';
  const isGrey = expression?.listType === 'GREY';
  const list = t(isGrey ? 'greyListWordText' : 'whiteListWordText');
  switch (reason) {
    case 'reasonCleanGreyList':
      return t(reason, rule);
    case 'reasonCleanCookieName':
      return t(reason, rule, list);
    case 'reasonCADSiteDataCookie':
    case 'reasonCADSiteDataCookieRestart':
    case 'reasonCleanCookieExpired':
    case 'reasonCleanCookieExpiredRestart':
    case 'reasonCleanNoList':
    case 'reasonCleanStartupNoList':
      return t(reason, cookie.hostname);
  }
};

/** The cookies of one store, grouped by site and reason. */
const CleanedCookies = ({ cookies }: { cookies: readonly CleanedCookie[] }) => {
  const groups = Map.groupBy(
    cookies,
    ({ cookie, reason }) => `${cookie.hostname}\0${reason}`,
  );
  return [...groups].map(([key, group]) => {
    const [first] = group;
    const names = group.map(({ cookie }) => cookie.name).join(', ');
    return (
      first && (
        <div
          className="alert alert-danger"
          key={key}
          role="alert"
          style={{ marginLeft: '10px' }}
        >
          {`${first.cookie.hostname} (${names}): ${describeReason(first)}`}
        </div>
      )
    );
  });
};

const Details = ({ log }: { log: ActivityLog }) => {
  const containerNames = useAppState((state) => state.containerNames);
  const containers = useAppState((s) => s.settings.contextualIdentities);
  const stores = Object.entries(log.storeIds);
  return (
    <div className="card-body">
      {SITE_DATA_TYPES.map((type) => {
        const domains = log.browsingDataCleanup?.[type] ?? [];
        return (
          domains.length > 0 && (
            <div
              className="alert alert-info"
              key={type}
              role="alert"
              style={{ marginLeft: '10px' }}
            >
              {t(
                'activityLogSiteDataDomainsText',
                siteDataText(type),
                domains.join(', '),
              )}
            </div>
          )
        );
      })}
      {stores.map(([id, cookies]) => (
        <div key={id}>
          {(stores.length > 1 || containers) && (
            <h6>{`${containerNames[id] ?? ''} (${id})`.trim()}</h6>
          )}
          <CleanedCookies cookies={cookies} />
        </div>
      ))}
    </div>
  );
};

const summarize = ({
  browsingDataCleanup = {},
  dateTime,
  recentlyCleaned,
  storeIds,
}: ActivityLog): string => {
  const sites = [
    ...new Set([
      ...Object.values(storeIds)
        .flat()
        .map(({ cookie }) => cookie.hostname),
      ...Object.values(browsingDataCleanup).flat(),
    ]),
  ];
  const message = t(
    'notificationContent',
    String(recentlyCleaned),
    String(sites.length),
    sites.slice(0, 5).join(', ') || '(Private)',
  );
  const date = new Date(dateTime).toLocaleString([], { timeZoneName: 'short' });
  return `${date} - ${message} ...`;
};

/** A cleanup can hold thousands of cookies, so it only renders when it changes. */
const Entry = memo(function Entry({
  isOpen,
  log,
  onToggle,
}: {
  isOpen: boolean;
  log: ActivityLog;
  onToggle: (dateTime: string) => void;
}) {
  const settings = useAppState((state) => state.settings);
  const send = useSend();
  const { dateTime } = log;
  const summary = useMemo(() => summarize(log), [log]);
  const remove = () => send({ dateTime, type: 'removeActivity' });
  const restore = async () => {
    const cookies = Object.values(log.storeIds).flat();
    try {
      await Promise.all(cookies.map(({ cookie }) => restoreCookie(cookie)));
      remove();
    } catch (e) {
      logError('Could not restore all cookies', e);
      notifyError({ settings }, e);
    }
  };
  return (
    <div className="card">
      <div className="card-header d-flex">
        {log.recentlyCleaned > 0 ? (
          <IconButton
            className="btn-primary me-auto"
            icon="rotate-left"
            onClick={() => void restore()}
            title={t('restoreText')}
          />
        ) : (
          <div className="me-auto" style={{ minWidth: '42px' }} />
        )}
        <h5 className="mb-0 overflow-x-hidden">
          <button
            aria-controls={`details-${dateTime}`}
            aria-expanded={isOpen}
            className={`btn btn-link ${isOpen ? '' : 'collapsed'}`}
            onClick={() => onToggle(dateTime)}
            type="button"
          >
            {summary}
          </button>
        </h5>
        <IconButton
          className="btn-outline-danger ms-auto"
          icon="trash"
          onClick={remove}
          title={t('removeActivityLogEntryText')}
        />
      </div>
      <div
        className={`collapse ${isOpen ? 'show' : ''}`}
        id={`details-${dateTime}`}
      >
        {isOpen && <Details log={log} />}
      </div>
    </div>
  );
});

/** The latest cleanups. One of them is open at a time. */
export const ActivityTable = ({ limit = 10 }: { limit?: number }) => {
  const activityLog = useAppState((state) => state.activityLog);
  const [openEntry, setOpenEntry] = useState<string>();
  const [toggle] = useState(
    () => (dateTime: string) =>
      setOpenEntry((open) => (open === dateTime ? undefined : dateTime)),
  );
  if (activityLog.length === 0) {
    return (
      <div className="alert alert-primary" role="alert">
        <i>
          {t('noCleanupLogText')}
          <br /> {t('noPrivateLogging')}
        </i>
      </div>
    );
  }
  return (
    <div className="accordion" id="accordion" style={{ marginBottom: '10px' }}>
      {activityLog.slice(0, limit).map((log) => (
        <Entry
          isOpen={log.dateTime === openEntry}
          key={log.dateTime}
          log={log}
          onToggle={toggle}
        />
      ))}
    </div>
  );
};
