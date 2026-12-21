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

import { SiteDataType } from '../../../typings/Enums';

import * as React from 'react';
import { connect } from 'react-redux';
import { Dispatch } from 'redux';
import { cookieCleanupUI } from '../../../redux/Actions';
import {
  clearCookiesForThisDomain,
  clearLocalStorageForThisDomain,
} from '../../../services/CleanupService';
import { isChrome } from '../../../services/Libs';
import { ReduxAction } from '../../../typings/ReduxConstants';
import CleanDataButton from './CleanDataButton';

interface DispatchProps {
  onCookieCleanup: (payload: CleanupProperties) => void;
}

interface OwnProps {
  hostname: string;
  open: boolean;
  tab: browser.tabs.Tab;
}

interface StateProps {
  cache: CacheMap;
  settings: MapToSettingObject;
}

type CleanCollapseComponentProps = DispatchProps & OwnProps & StateProps;

const CleanCollapseGroup: React.FunctionComponent<
  CleanCollapseComponentProps
> = (props) => {
  const { cache, hostname, open, settings, tab, onCookieCleanup } = props;
  const state = { cache, settings };
  const showPluginData = !isChrome(cache);
  return (
    <div
      className={`row justify-content-center collapse${open ? ' show' : ''}`}
      id="cleanCollapse"
      role="group"
      style={{
        alignItems: 'center',
        backgroundColor: 'var(--cad-bar-bg)',
        borderBottom: '1px solid var(--cad-bar-border)',
        padding: '4px 4px 8px 4px',
      }}
    >
      <div className="btn-group-vertical">
        <CleanDataButton
          tab={tab}
          btnColor="btn-warning"
          onClick={async () => {
            onCookieCleanup({
              greyCleanup: false,
              ignoreOpenTabs: true,
            });
            return true;
          }}
          title={browser.i18n.getMessage('cookieCleanupIgnoreOpenTabsText')}
          text={browser.i18n.getMessage('cleanIgnoringOpenTabsText')}
        />
        <button
          aria-disabled={true}
          className="px-2 btn btn-light w-100 text-danger fw-bold"
          disabled={true}
          type="button"
        >
          {browser.i18n.getMessage('cleanupActionsBypass')}
        </button>
        <CleanDataButton tab={tab} siteData="All" hostname={hostname} />
        <CleanDataButton
          tab={tab}
          altColor
          siteData={SiteDataType.CACHE}
          hostname={hostname}
        />
        <CleanDataButton
          tab={tab}
          onClick={async () => {
            return await clearCookiesForThisDomain(state, tab);
          }}
          title={browser.i18n.getMessage('manualCleanSiteDataCookiesDomain', [
            hostname,
          ])}
          text={browser.i18n.getMessage('manualCleanSiteDataCookies')}
        />
        <CleanDataButton
          tab={tab}
          altColor
          siteData={SiteDataType.INDEXEDDB}
          hostname={hostname}
        />
        <CleanDataButton
          tab={tab}
          onClick={async () => {
            return await clearLocalStorageForThisDomain(state, tab);
          }}
          siteData={SiteDataType.LOCALSTORAGE}
          hostname={hostname}
        />
        {showPluginData && (
          <CleanDataButton
            tab={tab}
            altColor
            siteData={SiteDataType.PLUGINDATA}
            hostname={hostname}
          />
        )}
        <CleanDataButton
          tab={tab}
          altColor={!showPluginData}
          siteData={SiteDataType.SERVICEWORKERS}
          hostname={hostname}
        />
      </div>
    </div>
  );
};

const mapDispatchToProps = (dispatch: Dispatch<ReduxAction>) => ({
  onCookieCleanup(payload: CleanupProperties) {
    dispatch(cookieCleanupUI(payload));
  },
});

const mapStateToProps = (state: State) => ({
  cache: state.cache,
  settings: state.settings,
});

export default connect(mapStateToProps, mapDispatchToProps)(CleanCollapseGroup);
