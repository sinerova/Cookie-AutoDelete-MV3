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
import { POPUP_PORT_PREFIX } from '../../services/PopupPortService';
import { ListType, SettingID } from '../../typings/Enums';

import { Component } from 'react';
import { connect } from 'react-redux';
import { Dispatch } from 'redux';
import {
  addExpressionUI,
  cookieCleanupUI,
  updateSetting,
} from '../../redux/Actions';
import {
  CADCOOKIENAME,
  extractMainDomain,
  getAllCookiesForDomain,
  getHostname,
  getSetting,
  isAnIP,
  isChrome,
  isFirefoxNotAndroid,
  localFileToRegex,
  parseCookieStoreId,
} from '../../services/Libs';
import { ReduxAction } from '../../typings/ReduxConstants';
import ActivityTable from '../common_components/ActivityTable';
import HostPermissionBanner from '../common_components/HostPermissionBanner';
import IconButton from '../common_components/IconButton';
import CleanCollapseGroup from './components/CleanCollapseGroup';
import FilteredExpression from './components/FilteredExpression';
import { animateFlash } from './popupLib';

interface DispatchProps {
  onUpdateSetting: (newSetting: Setting) => void;
  onNewExpression: (payload: Expression) => void;
  onCookieCleanup: (payload: CleanupProperties) => void;
}

interface StateProps {
  cache: CacheMap;
  contextualIdentities: boolean;
  settings: MapToSettingObject;
  sizePopup: number;
}

interface OwnProps {
  /** The active tab, looked up before the popup renders. */
  initialTab: browser.tabs.Tab | undefined;
}

class InitialState {
  public cleanOpen = false;
  public cookieCount = 0;
}

type PopupAppComponentProps = DispatchProps & StateProps & OwnProps;

class App extends Component<PopupAppComponentProps, InitialState> {
  public state = new InitialState();
  // The popup lives for one tab, so these never change.
  private readonly tab = this.props.initialTab;
  private readonly storeId = this.tabStoreId();
  public port: browser.runtime.Port | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private unmounted = false;
  private cookieCountInFlight = false;
  private cookieCountPending = false;

  private applyPopupSize() {
    const size = Number(this.props.sizePopup) || 16;
    document.documentElement.style.fontSize = `${size}px`;
    if (isChrome(this.props.cache)) {
      // Chrome requires min width otherwise the layout is messed up
      document.documentElement.style.minWidth = `${430 + (size - 10) * 35}px`;
    }
  }

  private tabStoreId() {
    const { cache, contextualIdentities, initialTab: tab } = this.props;
    const rawStoreId = tab?.cookieStoreId || (tab?.incognito ? '1' : undefined);
    return rawStoreId === '1' && isChrome(cache)
      ? 'private'
      : parseCookieStoreId(contextualIdentities, rawStoreId);
  }

  public componentDidMount() {
    this.applyPopupSize();
    this.connectPort();
  }

  public componentDidUpdate(prevProps: PopupAppComponentProps) {
    if (prevProps.sizePopup !== this.props.sizePopup) {
      this.applyPopupSize();
    }
  }

  public componentWillUnmount() {
    this.unmounted = true;
    this.disconnectPort();
  }

  /**
   * The background pushes a message over this port whenever cookies of the
   * current site change. If the background was suspended the port closes and
   * we reconnect, which wakes it up again.
   */
  public connectPort() {
    const { tab, storeId } = this;
    const hostname = getHostname(tab?.url);
    if (this.port || this.unmounted || !tab || !hostname) return;
    const port = browser.runtime.connect({
      name: `${POPUP_PORT_PREFIX}${hostname},${storeId.replace(',', '-')}`,
    });
    this.port = port;
    port.onMessage.addListener((m) => {
      const msg = m as CookieCountMsg;
      if (msg.cookieUpdated !== undefined && msg.cookieUpdated) {
        this.setPopupCookieCount();
      }
    });
    port.onDisconnect.addListener(() => {
      if (this.port === port) this.port = null;
      if (this.unmounted) return;
      this.reconnectTimer = setTimeout(() => this.connectPort(), 500);
    });
  }

  public disconnectPort() {
    clearTimeout(this.reconnectTimer);
    if (this.port) {
      this.port.disconnect();
      this.port = null;
    }
  }

  public async setPopupCookieCount() {
    const { tab } = this;
    if (!tab || !tab.url || this.unmounted) return;
    if (this.cookieCountInFlight) {
      this.cookieCountPending = true;
      return;
    }
    this.cookieCountInFlight = true;
    try {
      do {
        this.cookieCountPending = false;
        const { cache, settings } = this.props;
        const cookies = await getAllCookiesForDomain({ cache, settings }, tab);

        if (this.unmounted) return;
        const cookieCount = cookies
          ? cookies.length -
            cookies.filter((cookie) => cookie.name === CADCOOKIENAME).length
          : 0;
        this.setState((prev) =>
          prev.cookieCount === cookieCount ? null : { cookieCount },
        );
      } while (this.cookieCountPending && !this.unmounted);
    } finally {
      this.cookieCountInFlight = false;
      this.cookieCountPending = false;
    }
  }

  public render() {
    const { tab, storeId } = this;
    if (!tab) {
      return 'Loading';
    }
    const {
      cache,
      contextualIdentities,
      onNewExpression,
      onCookieCleanup,
      onUpdateSetting,
      settings,
    } = this.props;
    const activeMode = settings[SettingID.ACTIVE_MODE];
    const notifyAuto = settings[SettingID.NOTIFY_AUTO];
    const hostname = getHostname(tab.url);
    const mainDomain = extractMainDomain(hostname);
    const addableHostnames = [
      hostname === mainDomain ? undefined : `*.${mainDomain}`,
      hostname,
    ].filter(Boolean) as string[];
    if (hostname !== '' && !isAnIP(tab.url) && !hostname.startsWith('file:')) {
      addableHostnames.push(`*.${hostname}`);
    }

    return (
      <div
        id="cadPopup"
        className="container-fluid"
        style={{
          overflow: 'auto',
        }}
        onClick={(e) => {
          // Any click except on the toggle button closes the cleaning options.
          if (
            this.state.cleanOpen &&
            !(e.target as HTMLElement).closest('[data-clean-toggle]')
          ) {
            this.setState({ cleanOpen: false });
          }
        }}
      >
        <HostPermissionBanner />
        <div
          className="row pt-2"
          style={{
            alignItems: 'center',
            backgroundColor: 'var(--cad-bar-bg)',
            justifyContent: 'center',
          }}
        >
          <span id="CADTitle">{browser.i18n.getMessage('extensionName')}</span>
          &nbsp;
          <span id="CADVersion" style={{ fontWeight: 'bold' }}>
            {browser.runtime.getManifest().version}
          </span>
        </div>
        <div
          className="row justify-content-center p-1"
          style={{
            alignItems: 'center',
            backgroundColor: 'var(--cad-bar-bg)',
            borderBottom: '1px solid var(--cad-bar-border)',
          }}
        >
          <IconButton
            iconName="power-off"
            className={`btn-${activeMode.value ? 'success' : 'danger'} m-1`}
            onClick={() =>
              onUpdateSetting({
                ...activeMode,
                value: !activeMode.value,
              })
            }
            title={
              activeMode.value
                ? browser.i18n.getMessage('disableAutoDeleteText')
                : browser.i18n.getMessage('enableAutoDeleteText')
            }
            text={
              activeMode.value
                ? browser.i18n.getMessage('autoDeleteEnabledText')
                : browser.i18n.getMessage('autoDeleteDisabledText')
            }
          />
          <IconButton
            iconName={notifyAuto.value ? 'bell' : 'bell-slash'}
            className={`btn-${notifyAuto.value ? 'success' : 'danger'} m-1`}
            onClick={() =>
              onUpdateSetting({
                ...notifyAuto,
                value: !notifyAuto.value,
              })
            }
            title={browser.i18n.getMessage('toggleNotificationText')}
            text={
              notifyAuto.value
                ? browser.i18n.getMessage('notificationEnabledText')
                : browser.i18n.getMessage('notificationDisabledText')
            }
          />
          <div
            id="cleanButtonContainer"
            className="btn-group m-1"
            role="group"
            aria-label="Clean Actions Group"
          >
            <IconButton
              iconName="eraser"
              className="btn-warning"
              type="button"
              onClick={() => {
                onCookieCleanup({
                  greyCleanup: false,
                  ignoreOpenTabs: false,
                });
                animateFlash(
                  document.getElementById('cleanButtonContainer'),
                  true,
                );
              }}
              title={browser.i18n.getMessage('cookieCleanupText')}
              text={browser.i18n.getMessage('cleanText')}
            />

            <button
              aria-controls="cleanCollapse"
              aria-expanded={this.state.cleanOpen}
              className="btn btn-warning dropdown-toggle dropdown-toggle-split"
              data-clean-toggle
              onClick={() =>
                this.setState((prev) => ({ cleanOpen: !prev.cleanOpen }))
              }
              role="button"
              type="button"
              style={{
                borderLeftColor: 'rgb(176, 132, 0)',
                transform: 'translate3d(-3px, 0px, 0px)',
              }}
            >
              <span className="visually-hidden">
                {browser.i18n.getMessage('dropdownAdditionalCleaningOptions')}
              </span>
            </button>
          </div>
          <IconButton
            iconName="gear"
            className="btn-info m-1"
            onClick={() => {
              if (isFirefoxNotAndroid(cache)) {
                browser.tabs.create({
                  cookieStoreId: tab.cookieStoreId,
                  index: tab.index + 1,
                  url: '/settings/settings.html#tabSettings',
                });
              } else {
                browser.tabs.create({
                  index: tab.index + 1,
                  url: '/settings/settings.html#tabSettings',
                });
              }
              window.close();
            }}
            title={browser.i18n.getMessage('preferencesText')}
            text={browser.i18n.getMessage('preferencesText')}
          />
        </div>
        <CleanCollapseGroup
          hostname={hostname || ''}
          open={this.state.cleanOpen}
          tab={tab}
        />

        <div
          className="row g-0"
          style={{
            alignItems: 'center',
            margin: '8px 0',
          }}
        >
          {tab.favIconUrl && !tab.favIconUrl.startsWith('chrome:') && (
            <img
              alt={'favIcon'}
              src={tab.favIconUrl}
              style={{
                height: '20px',
                marginRight: '7px',
                verticalAlign: 'middle',
                width: '20px',
              }}
            />
          )}
          <div className="col">
            <span
              style={{
                fontSize: '1.25em',
                marginRight: '8px',
                verticalAlign: 'middle',
              }}
            >
              {`${hostname}${
                contextualIdentities && cache[storeId] !== undefined
                  ? ` (${cache[storeId]})`
                  : ''
              }`}
            </span>
          </div>
          <div
            className="col-3"
            style={{
              fontSize: '1.1em',
              textAlign: 'center',
            }}
          >
            <span id="CADCookieText">
              {browser.i18n.getMessage('popupCookieCountText')}
            </span>
            :&nbsp;
            <span
              id="CADCookieCount"
              style={{
                fontWeight: 'bold',
              }}
            >
              {this.state.cookieCount}
            </span>
          </div>
        </div>

        {addableHostnames.map((addableHostname) => (
          <div
            key={addableHostname}
            style={{
              alignItems: 'center',
              display: 'flex',
              margin: '8px 0',
            }}
            className="row"
          >
            <div
              style={{
                flex: 1,
              }}
            >
              {addableHostname}
            </div>
            <div
              className="btn-group"
              style={{
                marginLeft: '8px',
              }}
            >
              <IconButton
                className="btn-secondary"
                onClick={() => {
                  onNewExpression({
                    expression: localFileToRegex(addableHostname),
                    listType: ListType.GREY,
                    storeId,
                  });
                }}
                iconName="plus"
                title={browser.i18n.getMessage('toGreyListText')}
                text={browser.i18n.getMessage('greyListWordText')}
              />

              <IconButton
                className="btn-primary"
                onClick={() => {
                  onNewExpression({
                    expression: localFileToRegex(addableHostname),
                    listType: ListType.WHITE,
                    storeId,
                  });
                }}
                iconName="plus"
                title={browser.i18n.getMessage('toWhiteListText')}
                text={browser.i18n.getMessage('whiteListWordText')}
              />
            </div>
          </div>
        ))}

        <div
          className="row"
          style={{
            margin: '8px 0',
          }}
        >
          <FilteredExpression url={hostname} storeId={storeId} />
        </div>
        <ActivityTable numberToShow={3} />
      </div>
    );
  }
}

const mapStateToProps = (state: State) => ({
  cache: state.cache,
  contextualIdentities: Boolean(
    getSetting(state, SettingID.CONTEXTUAL_IDENTITIES),
  ),
  settings: state.settings,
  sizePopup: Number(getSetting(state, SettingID.SIZE_POPUP)) || 16,
});

const mapDispatchToProps = (dispatch: Dispatch<ReduxAction>) => ({
  onUpdateSetting(newSetting: Setting) {
    dispatch(updateSetting(newSetting));
  },
  onNewExpression(payload: Expression) {
    dispatch(addExpressionUI(payload));
  },
  onCookieCleanup(payload: CleanupProperties) {
    dispatch(cookieCleanupUI(payload));
  },
});

export default connect(mapStateToProps, mapDispatchToProps)(App);
