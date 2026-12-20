/**
 * Copyright (c) 2017-2022 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import {
  ListType,
  ReasonClean,
  ReasonKeep,
  SettingID,
  SiteDataType,
} from '../../typings/Enums';

import * as React from 'react';
import { connect } from 'react-redux';
import { Dispatch } from 'redux';
import { removeActivity } from '../../redux/Actions';
import {
  cadLog,
  getSetting,
  returnOptionalCookieAPIAttributes,
  siteDataToBrowser,
  throwErrorNotification,
} from '../../services/Libs';
import { ReduxAction } from '../../typings/ReduxConstants';
import IconButton from './IconButton';

type ActivitySummary = {
  total: string;
  domains: string;
};

// ActivityLog entries in Redux state are immutable once added, so caching by
// object identity avoids rescanning cleaned cookies on unrelated re-renders.
const summaryCache = new WeakMap<ActivityLog, ActivitySummary>();

const createSummary = (cleanupObj: ActivityLog): ActivitySummary => {
  const cached = summaryCache.get(cleanupObj);
  if (cached) {
    return cached;
  }

  const domainSet = new Set<string>();
  Object.values(cleanupObj.storeIds).forEach((value) => {
    value.forEach((deletedLog) => domainSet.add(deletedLog.cookie.hostname));
  });
  if (cleanupObj.browsingDataCleanup) {
    Object.values(cleanupObj.browsingDataCleanup).forEach((sd) => {
      sd?.forEach((domain) => domainSet.add(domain));
    });
  }

  const summary: ActivitySummary = {
    total: domainSet.size.toString(),
    domains: Array.from(domainSet).slice(0, 5).join(', '),
  };
  summaryCache.set(cleanupObj, summary);
  return summary;
};

const createDetailedSummary = (cleanReasonObjects: CleanReasonObject[]) => {
  const grouped: { [groupKey: string]: CleanReasonObject[] } = {};
  cleanReasonObjects.forEach((obj) => {
    const groupKey = `${obj.cookie.hostname}\0${obj.reason}`;
    if (grouped[groupKey]) {
      grouped[groupKey].push(obj);
    } else {
      grouped[groupKey] = [obj];
    }
  });
  return Object.entries(grouped).map(([groupKey, cleanReasonObj]) => {
    const domain = cleanReasonObj[0].cookie.hostname;
    return (
      <div
        style={{
          marginLeft: '10px',
        }}
        className={`alert alert-danger`}
        key={groupKey}
        role="alert"
      >
        {`${domain} (${cleanReasonObj
          .map((obj) => obj.cookie.name)
          .join(', ')}): ${returnReasonMessages(cleanReasonObj[0])}`}
      </div>
    );
  });
};

/** The open entry's details. Only built for the entry that is open. */
const createDetails = (
  log: ActivityLog,
  cache: CacheMap,
  contextualIdentities: boolean,
) => {
  const browsingDataEntries = Object.entries(log.browsingDataCleanup || {});
  const storeIdEntries = Object.entries(log.storeIds);
  return (
    <div className="card-body">
      {browsingDataEntries.map(([siteData, domains]) => {
        if (!domains || domains.length === 0) return '';
        return (
          <div
            key={`${siteData}-${log.dateTime}`}
            style={{
              marginLeft: '10px',
            }}
            className={`alert alert-info`}
            role="alert"
          >
            {browser.i18n.getMessage('activityLogSiteDataDomainsText', [
              browser.i18n.getMessage(
                `${siteDataToBrowser(siteData as SiteDataType)}Text`,
              ),
              domains.join(', '),
            ])}
          </div>
        );
      })}
      {storeIdEntries.map(([storeId, cleanReasonObjects]) => {
        const name = cache[storeId] !== undefined ? `${cache[storeId]} ` : '';
        return (
          <div key={`${storeId}-${log.dateTime}`}>
            {(storeIdEntries.length > 1 || contextualIdentities) && (
              <h6>{`${name}(${storeId})`}</h6>
            )}
            {createDetailedSummary(cleanReasonObjects)}
          </div>
        );
      })}
    </div>
  );
};

export const returnReasonMessages = (cleanReasonObject: CleanReasonObject) => {
  const { reason } = cleanReasonObject;
  const { hostname, mainDomain } = cleanReasonObject.cookie;
  const matchedExpression = cleanReasonObject.expression;
  switch (reason) {
    case ReasonClean.CADSiteDataCookie:
    case ReasonClean.CADSiteDataCookieRestart:
    case ReasonClean.ExpiredCookie:
    case ReasonClean.ExpiredCookieRestart: {
      return browser.i18n.getMessage(reason, [hostname]);
    }
    case ReasonKeep.OpenTabs: {
      return browser.i18n.getMessage(reason, [mainDomain]);
    }

    case ReasonClean.NoMatchedExpression:
    case ReasonClean.StartupNoMatchedExpression: {
      return browser.i18n.getMessage(reason, [hostname]);
    }

    case ReasonClean.StartupCleanupAndGreyList: {
      return browser.i18n.getMessage(reason, [
        matchedExpression ? matchedExpression.expression : '',
      ]);
    }

    case ReasonClean.MatchedExpressionButNoCookieName:
    case ReasonKeep.MatchedExpression: {
      return browser.i18n.getMessage(reason, [
        matchedExpression ? matchedExpression.expression : '',
        matchedExpression && matchedExpression.listType === ListType.GREY
          ? browser.i18n.getMessage('greyListWordText')
          : browser.i18n.getMessage('whiteListWordText'),
      ]);
    }

    default:
      return '';
  }
};

type ActivityAction = (log: ActivityLog) => void;

interface StateProps {
  activityLog: ReadonlyArray<ActivityLog>;
  cache: CacheMap;
  contextualIdentities: boolean;
  debug: boolean;
  notifyDuration: number;
}

interface DispatchProps {
  onRemoveActivity: ActivityAction;
}

interface OwnProps {
  numberToShow?: number;
}

type ActivityTableProps = OwnProps & StateProps & DispatchProps;

const restoreCookies = async (
  cache: CacheMap,
  debug: boolean,
  notifyDuration: number,
  log: ActivityLog,
  onRemoveActivity: ActivityAction,
) => {
  const cleanReasonObjsArrays = Object.values(log.storeIds);
  const promiseArr: Promise<browser.cookies.Cookie | null>[] = [];
  if (debug) {
    const sanitizedStoreIds = Object.fromEntries(
      Object.entries(log.storeIds).map(([storeId, objs]) => [
        storeId,
        objs.map((obj) => ({
          ...obj,
          cookie: { ...obj.cookie, value: '***' },
        })),
      ]),
    );
    cadLog(
      {
        msg: `ActivityTable.restoreCookies:  Restoring Cookies for triggered ActivityLog entry`,
        x: { ...log, storeIds: sanitizedStoreIds },
      },
      debug,
    );
  }
  for (const cleanReasonObjs of cleanReasonObjsArrays) {
    for (const obj of cleanReasonObjs) {
      // Cannot set cookies from file:// protocols
      if (obj.cookie.preparedCookieDomain.startsWith('file:')) {
        cadLog(
          {
            msg: 'Cookie appears to come from a local file.  Cannot be restored normally.',
            type: 'warn',
            x: { ...obj.cookie, value: '***' },
          },
          debug,
        );
        continue;
      }
      // Silently ignore cookies with no domain
      if (obj.cookie.preparedCookieDomain.trim() === '') {
        cadLog(
          {
            msg: 'Cookie appears to have no domain.  Cannot restore.',
            type: 'warn',
            x: { ...obj.cookie, value: '***' },
          },
          debug,
        );
        continue;
      }
      const {
        domain,
        expirationDate,
        firstPartyDomain,
        hostOnly,
        httpOnly,
        name,
        partitionKey,
        path,
        sameSite,
        secure,
        storeId,
        value,
      } = obj.cookie;
      // Prefix fun: https://developer.mozilla.org/en-US/docs/Web/HTTP/Cookies#Cookie_prefixes
      // Since the cookies returned through web-extension API should already be validated,
      // we are not doing any validations for __Secure- cookies.
      // For cookies starting with __Secure-, secure attribute should already be true,
      // and url should already start with https://
      // Only modify cookie names starting with __Host- as it shouldn't have domain.
      const cookieProperties = {
        ...returnOptionalCookieAPIAttributes(
          { cache },
          {
            firstPartyDomain,
            partitionKey,
          },
        ),
        domain: name.startsWith('__Host-') || hostOnly ? undefined : domain,
        expirationDate,
        httpOnly,
        name,
        path,
        sameSite,
        secure,
        storeId,
        url: obj.cookie.preparedCookieDomain,
        value,
      };
      promiseArr.push(browser.cookies.set(cookieProperties));
    }
  }
  const results = await Promise.allSettled(promiseArr);
  const failures = results.filter(
    (r): r is PromiseRejectedResult => r.status === 'rejected',
  );
  if (failures.length > 0) {
    const firstError = failures[0].reason;
    if (firstError instanceof Error) {
      throwErrorNotification(firstError, notifyDuration);
    }
    cadLog(
      {
        msg: `An Error occurred while trying to restore ${failures.length} of ${results.length} cookie(s).`,
        type: 'error',
        x: failures.map((f) => f.reason),
      },
      debug,
    );
    // eslint-disable-next-line no-console
    console.error(firstError);
    return;
  }
  // Restore didn't fail
  onRemoveActivity(log);
};

const ActivityTable: React.FunctionComponent<ActivityTableProps> = (props) => {
  const {
    activityLog,
    cache,
    contextualIdentities,
    debug,
    notifyDuration,
    numberToShow,
    onRemoveActivity,
  } = props;
  // Only one entry is open at a time (accordion); keyed by time so removing entries keeps it right.
  const [openKey, setOpenKey] = React.useState<string | null>(null);
  if (props.activityLog.length === 0) {
    return (
      <div className="alert alert-primary" role="alert">
        <i>
          {browser.i18n.getMessage('noCleanupLogText')}
          <br /> {browser.i18n.getMessage('noPrivateLogging')}
        </i>
      </div>
    );
  }
  const filtered = activityLog.slice(0, numberToShow || 10);
  return (
    <div
      className="accordion"
      id="accordion"
      style={{
        marginBottom: '10px',
      }}
    >
      {filtered.map((log, index) => {
        const logKey = String(log.dateTime);
        const isOpen = openKey === logKey;
        const summary = createSummary(log);
        const message = browser.i18n.getMessage('notificationContent', [
          log.recentlyCleaned.toString(),
          summary.total,
          summary.domains !== '' ? summary.domains : '(Private)',
        ]);
        return (
          <div key={logKey} className="card">
            <div
              style={{ display: 'flex' }}
              className="card-header"
              id={`heading${index}`}
            >
              {(log.recentlyCleaned > 0 && (
                <IconButton
                  className={'btn-primary me-auto'}
                  iconName={'rotate-left'}
                  onClick={() =>
                    restoreCookies(
                      cache,
                      debug,
                      notifyDuration,
                      log,
                      onRemoveActivity,
                    )
                  }
                  title={browser.i18n.getMessage('restoreText')}
                />
              )) || <div className={'me-auto'} style={{ minWidth: '42px' }} />}
              <h5
                className="mb-0"
                style={{
                  overflowX: 'hidden',
                }}
              >
                <button
                  className={`btn btn-link${isOpen ? '' : ' collapsed'}`}
                  type="button"
                  onClick={() => setOpenKey(isOpen ? null : logKey)}
                  aria-expanded={isOpen}
                  aria-controls={`collapse${index}`}
                >
                  {`${new Date(log.dateTime).toLocaleString([], {
                    timeZoneName: 'short',
                  })} - ${message} ...`}
                </button>
              </h5>
              <IconButton
                className={'btn-outline-danger ms-auto'}
                iconName={'trash'}
                onClick={() => onRemoveActivity(log)}
                title={browser.i18n.getMessage('removeActivityLogEntryText')}
              />
            </div>
            <div
              id={`collapse${index}`}
              className={`collapse${isOpen ? ' show' : ''}`}
              aria-labelledby={`heading${index}`}
            >
              {isOpen && createDetails(log, cache, contextualIdentities)}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const mapStateToProps = (state: State) => {
  const { activityLog, cache } = state;
  return {
    activityLog,
    cache,
    contextualIdentities: Boolean(
      getSetting(state, SettingID.CONTEXTUAL_IDENTITIES),
    ),
    debug: Boolean(getSetting(state, SettingID.DEBUG_MODE)),
    notifyDuration: Number(getSetting(state, SettingID.NOTIFY_DURATION)),
  };
};

const mapDispatchToProps = (dispatch: Dispatch<ReduxAction>) => ({
  onRemoveActivity(activity: ActivityLog) {
    dispatch(removeActivity(activity));
  },
});

export default connect(mapStateToProps, mapDispatchToProps)(ActivityTable);
