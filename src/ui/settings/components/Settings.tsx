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
import { SettingID } from '../../../typings/Enums';

import * as React from 'react';
import { connect } from 'react-redux';
import { Dispatch } from 'redux';
import {
  resetSettings,
  updateSetting,
  updateSettings,
} from '../../../redux/Actions';
import { isObsoleteSetting, readSettingValue } from '../../../redux/Migrate';
import { initialState } from '../../../redux/State';
import {
  cadLog,
  isChrome,
  isFirefox,
  isFirefoxNotAndroid,
  SITEDATATYPES,
  siteDataToBrowser,
} from '../../../services/Libs';
import { ReduxAction } from '../../../typings/ReduxConstants';
import CheckboxSetting from '../../common_components/CheckboxSetting';
import IconButton from '../../common_components/IconButton';
import SelectInput from '../../common_components/SelectInput';
import { normalizeTheme } from '../../theme';
import { downloadObjectAsJSON, isJsonFile } from '../../UILibs';
import ResultBanner from './ResultBanner';
import SettingsTooltip from './SettingsTooltip';

const styles = {
  buttonStyle: {
    height: 'max-content',
    padding: '0.75em',
    width: 'max-content',
  },
  inlineNumberInput: {
    display: 'inline',
    margin: '0 5px',
  },
};

const THEME_OPTIONS = [
  { messageKey: 'themeAutoText', value: 'auto' },
  { messageKey: 'themeLightText', value: 'light' },
  { messageKey: 'themeDarkText', value: 'dark' },
] as const;

interface StateProps {
  cache: CacheMap;
  settings: MapToSettingObject;
}

interface DispatchProps {
  onUpdateSetting: (setting: Setting) => void;
  onUpdateSettings: (settings: Setting[]) => void;
  onResetButtonClick: () => void;
}

type SettingProps = StateProps & DispatchProps;

class InitialState {
  public delayDraft: string | null = null;
  public error = '';
  public success = '';
}

class Settings extends React.Component<SettingProps> {
  public state = new InitialState();

  // Import Settings
  public importCoreSettings(importFile: File | undefined) {
    if (!importFile) return;
    const { settings } = this.props;
    const debug = settings[SettingID.DEBUG_MODE].value as boolean;
    cadLog(
      {
        msg: 'Import Core Settings received file for parsing.',
        x: {
          name: importFile.name,
          size: importFile.size,
          type: importFile.type,
        },
      },
      debug,
    );
    // Do check for import first!
    if (!isJsonFile(importFile)) {
      this.setError(
        new Error(
          `${browser.i18n.getMessage('importFileTypeInvalid')}:  ${
            importFile.name
          } (${importFile.type})`,
        ),
      );
      return;
    }
    const { onUpdateSettings } = this.props;
    const initialSettingKeys = Object.keys(initialState.settings);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        // Always a string, as it is read with readAsText().
        const result = reader.result as string;
        const jsonImport: { [k: string]: Record<string, unknown> } =
          JSON.parse(result);
        if (!Array.isArray(jsonImport.settings)) {
          cadLog(
            {
              msg: 'importCoreSettings:  Imported JSON does not have "settings" array',
              x: jsonImport,
            },
            debug,
          );
          this.setError(
            new Error(
              `${browser.i18n.getMessage(
                'importFileValidationFailed',
              )}. ${browser.i18n.getMessage('importMissingKey')} 'settings': ${
                importFile.name
              }`,
            ),
          );
          return;
        }
        const damaged = (jsonImport.settings as unknown[]).filter(
          (s) => typeof (s as Setting | null)?.name !== 'string',
        );
        if (damaged.length > 0) {
          this.setError(
            new Error(
              `${browser.i18n.getMessage(
                'importFileValidationFailed',
              )}:  ${damaged.map((s) => JSON.stringify(s)).join(', ')}`,
            ),
          );
          return;
        }
        // from { name, value } to name:{ name, value }
        // Settings removed in 4.0.0 are skipped so older exports still import.
        const newSettings: MapToSettingObject = (
          jsonImport.settings as unknown as Setting[]
        ).reduce((a: { [k: string]: Setting }, c: Setting) => {
          if (!isObsoleteSetting(c.name)) {
            a[c.name] = c;
          }
          return a;
        }, {});
        const settingKeys = Object.keys(newSettings);
        const unknownKeys = settingKeys.filter(
          (key) => !initialSettingKeys.includes(key),
        );
        if (unknownKeys.length > 0) {
          this.setError(
            new Error(
              `${browser.i18n.getMessage(
                'importCoreSettingsFailed',
              )}:  ${unknownKeys.join(', ')}`,
            ),
          );
          return;
        }
        const invalid = settingKeys.filter(
          (key) => readSettingValue(key, newSettings[key].value) === undefined,
        );
        if (invalid.length > 0) {
          this.setError(
            new Error(
              `${browser.i18n.getMessage(
                'importFileValidationFailed',
              )}:  ${invalid
                .map(
                  (key) => `${key} (${JSON.stringify(newSettings[key].value)})`,
                )
                .join(', ')}`,
            ),
          );
          return;
        }
        const changed: Setting[] = [];
        settingKeys.forEach((setting) => {
          if (settings[setting]?.value !== newSettings[setting].value) {
            cadLog(
              {
                msg: `Setting updated:  ${setting} (${settings[setting]?.value} => ${newSettings[setting].value})`,
              },
              debug,
            );
            changed.push(newSettings[setting]);
          } else {
            cadLog(
              {
                msg: `Setting remains unchanged:  ${setting} (${settings[setting]?.value})`,
              },
              debug,
            );
          }
        });
        if (changed.length > 0) onUpdateSettings(changed);
        this.setState({
          error: '',
          success: browser.i18n.getMessage('importCoreSettingsText'),
        });
      } catch (error: unknown) {
        if (error instanceof Error) {
          this.setState({
            error: error.toString(),
            success: '',
          });
        }
      }
    };

    reader.readAsText(importFile);
  }

  public exportCoreSettings() {
    const { settings } = this.props;
    // Convert from name:{name, value} to {name, value}
    const exportSettings: Setting[] = Object.values(settings);
    const downloadName = downloadObjectAsJSON(
      { settings: exportSettings },
      'CoreSettings',
    );
    cadLog(
      {
        msg: 'exportCoreSettings: Core Settings Exported.',
        type: 'info',
        x: downloadName,
      },
      settings[SettingID.DEBUG_MODE].value as boolean,
    );
    this.setState({
      error: '',
      success: `${browser.i18n.getMessage('exportSettingsText')}: ${downloadName}`,
    });
  }

  public render() {
    const { cache, onResetButtonClick, onUpdateSetting, settings } = this.props;
    const { error, success } = this.state;
    // Firefox for Android has no support for the options that need this.
    const isDesktop = isFirefoxNotAndroid(cache) || isChrome(cache);
    const checkbox = (
      id: SettingID,
      text: string,
      helpAnchor: string,
      note?: React.ReactNode,
    ) => (
      <div className="mb-2" key={id}>
        <CheckboxSetting
          inline={true}
          settingObject={settings[id]}
          text={text}
          updateSetting={onUpdateSetting}
        />
        <SettingsTooltip hrefURL={helpAnchor} />
        {note}
      </div>
    );
    return (
      <div>
        <h1>{browser.i18n.getMessage('settingsText')}</h1>
        <br />
        <div className="row g-0 justify-content-between justify-content-md-start">
          <div className="col-7 col-md-auto">
            <IconButton
              className="btn-primary"
              iconName="download"
              role="button"
              onClick={() => this.exportCoreSettings()}
              title={browser.i18n.getMessage('exportTitleTimestamp')}
              text={browser.i18n.getMessage('exportSettingsText')}
              styleReact={styles.buttonStyle}
            />
          </div>
          <div className="col-7 col-md-auto">
            <IconButton
              tag="input"
              className="btn-info"
              iconName="upload"
              type="file"
              accept="application/json, .json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                this.importCoreSettings(file);
                e.target.value = '';
              }}
              title={browser.i18n.getMessage('importCoreSettingsText')}
              text={browser.i18n.getMessage('importCoreSettingsText')}
              styleReact={styles.buttonStyle}
            />
          </div>
          <div className="col-7 col-md-auto">
            <IconButton
              className="btn-danger"
              role="button"
              onClick={() => {
                onResetButtonClick();
                this.setState({
                  error: '',
                  success: browser.i18n.getMessage('defaultSettingsText'),
                });
              }}
              iconName="rotate-left"
              title={browser.i18n.getMessage('defaultSettingsText')}
              text={browser.i18n.getMessage('defaultSettingsText')}
              styleReact={styles.buttonStyle}
            />
          </div>
        </div>
        <br />
        <ResultBanner
          kind="danger"
          onDismiss={() => this.setState({ error: '' })}
          text={error}
        />
        <ResultBanner
          kind="success"
          onDismiss={() => this.setState({ success: '' })}
          text={
            success && `${browser.i18n.getMessage('successText')} ${success}`
          }
        />

        <fieldset>
          <legend>{browser.i18n.getMessage('settingGroupAutoClean')}</legend>
          {checkbox(
            SettingID.ACTIVE_MODE,
            browser.i18n.getMessage('activeModeText'),
            '#enable-automatic-cleaning',
          )}
          <div className="mb-2">
            <input
              id="delayBeforeClean"
              type="number"
              className="form-control w-auto"
              style={styles.inlineNumberInput}
              onChange={(e) => {
                const raw = e.target.value;
                this.setState({ delayDraft: raw });
                const eValue = Number.parseInt(raw, 10);
                if (!Number.isNaN(eValue) && eValue >= 1 && eValue <= 2147483) {
                  onUpdateSetting({
                    name: SettingID.CLEAN_DELAY,
                    value: eValue,
                  });
                }
              }}
              onBlur={() => {
                this.setState({ delayDraft: null });
              }}
              value={
                this.state.delayDraft !== null
                  ? this.state.delayDraft
                  : String(settings[SettingID.CLEAN_DELAY].value)
              }
              min="1"
              max="2147483"
              size={10}
            />
            <label htmlFor="delayBeforeClean">
              {browser.i18n.getMessage('secondsText')}{' '}
              {browser.i18n.getMessage('activeModeDelayText')}
            </label>
            <SettingsTooltip hrefURL={'#delay-before-automatic-cleaning'} />
          </div>
          {checkbox(
            SettingID.CLEAN_DISCARDED,
            browser.i18n.getMessage('cleanDiscardedText'),
            '#enable-cleanup-for-discardedunloaded-tabs',
          )}
          {checkbox(
            SettingID.CLEAN_DOMAIN_CHANGE,
            browser.i18n.getMessage('cleanupDomainChangeText'),
            '#enable-cleanup-on-domain-change',
          )}
          {checkbox(
            SettingID.ENABLE_GREYLIST,
            browser.i18n.getMessage(SettingID.ENABLE_GREYLIST),
            '#enable-greylist-cleanup-on-browser-restart',
          )}
          {checkbox(
            SettingID.CLEAN_OPEN_TABS_STARTUP,
            browser.i18n.getMessage('cookieCleanUpOnStartText'),
            '#clean-cookies-from-open-tabs-on-startup',
          )}
          {checkbox(
            SettingID.CLEAN_EXPIRED,
            browser.i18n.getMessage('cleanExpiredCookiesText'),
            '#clean-all-expired-cookies',
          )}
        </fieldset>
        <hr />
        <fieldset>
          <legend>{browser.i18n.getMessage('settingGroupExpression')}</legend>
          <div className="alert alert-info">
            {browser.i18n.getMessage('groupExpressionDefaultNotice', [
              browser.i18n.getMessage('expressionListText'),
            ])}{' '}
            <SettingsTooltip hrefURL={'#default-expression-options'} />
          </div>
        </fieldset>
        <hr />
        {isDesktop && (
          <fieldset>
            <legend>
              {browser.i18n.getMessage('settingGroupOtherBrowsing')}
            </legend>
            {checkbox(
              SettingID.SITEDATA_EMPTY_ON_ENABLE,
              browser.i18n.getMessage('siteDataEmptyOnEnable'),
              '#clean-existing-data-for-newly-enabled-browsing-data-types',
            )}
            <div
              className={`alert alert-${
                settings[SettingID.SITEDATA_EMPTY_ON_ENABLE].value === true
                  ? 'warning'
                  : 'danger'
              }`}
            >
              {browser.i18n.getMessage(
                `browsingData${
                  settings[SettingID.SITEDATA_EMPTY_ON_ENABLE].value === true
                    ? ''
                    : 'NoEmpty'
                }Warning`,
              )}
            </div>
            {SITEDATATYPES.map((siteData) => {
              const name = siteDataToBrowser(siteData);
              return checkbox(
                `${name}Cleanup` as SettingID,
                browser.i18n.getMessage(`${name}CleanupText`),
                '#other-browsing-data-cleanup-options',
              );
            })}
          </fieldset>
        )}
        {isDesktop && <hr />}
        <fieldset>
          <legend>{browser.i18n.getMessage('settingGroupExtension')}</legend>
          {isFirefoxNotAndroid(cache) && (
            <>
              <div className="alert alert-warning">
                {browser.i18n.getMessage('containerSiteDataWarning')}
              </div>
              {checkbox(
                SettingID.CONTEXTUAL_IDENTITIES,
                browser.i18n.getMessage('contextualIdentitiesEnabledText'),
                '#enable-support-for-firefoxs-container-tabs',
              )}
            </>
          )}
          {isFirefoxNotAndroid(cache) &&
            settings[SettingID.CONTEXTUAL_IDENTITIES].value &&
            checkbox(
              SettingID.CONTEXTUAL_IDENTITIES_AUTOREMOVE,
              browser.i18n.getMessage('contextualIdentitiesAutoRemoveText'),
              '#enable-automatic-removal-of-expression-list-when-its-container-is-removed',
            )}
          {checkbox(
            SettingID.STAT_LOGGING,
            browser.i18n.getMessage('enableCleanupLogText'),
            '#enable-cleanup-log-and-counter',
            settings[SettingID.STAT_LOGGING].value && (
              <div className="alert alert-warning">
                {browser.i18n.getMessage('noPrivateLogging')}
              </div>
            ),
          )}
          {isDesktop &&
            checkbox(
              SettingID.NUM_COOKIES_ICON,
              browser.i18n.getMessage('showNumberOfCookiesInIconText'),
              '#show-number-of-cookies-for-that-domain',
            )}
          {isDesktop &&
            settings[SettingID.NUM_COOKIES_ICON].value === true &&
            checkbox(
              SettingID.KEEP_DEFAULT_ICON,
              browser.i18n.getMessage(SettingID.KEEP_DEFAULT_ICON),
              '#keep-default-icon-on-all-list-types',
            )}
          {checkbox(
            SettingID.NOTIFY_AUTO,
            browser.i18n.getMessage('notifyCookieCleanUpText'),
            '#show-notification-after-automatic-cleanup',
          )}
          {checkbox(
            SettingID.NOTIFY_MANUAL,
            browser.i18n.getMessage('manualNotificationsText'),
            '#show-notification-from-manual-site-data-cleanups',
          )}
          <div className="mb-2">
            <SelectInput
              numSize={9}
              numStart={1}
              settingObject={settings[SettingID.NOTIFY_DURATION]}
              text={`${browser.i18n.getMessage(
                'secondsText',
              )} ${browser.i18n.getMessage('notifyCookieCleanupDelayText')}`}
              updateSetting={onUpdateSetting}
            />
            <SettingsTooltip hrefURL={'#duration-for-notifications'} />
          </div>
          {checkbox(
            SettingID.ENABLE_NEW_POPUP,
            browser.i18n.getMessage(SettingID.ENABLE_NEW_POPUP),
            '#enable-popup-when-new-version-is-released',
          )}
          <div className="mb-2 d-flex align-items-center flex-wrap gap-2">
            <span id="themeLabel">{browser.i18n.getMessage('themeText')}</span>
            <div
              className="btn-group"
              role="radiogroup"
              aria-labelledby="themeLabel"
            >
              {THEME_OPTIONS.map(({ value, messageKey }) => (
                <React.Fragment key={value}>
                  <input
                    type="radio"
                    className="btn-check"
                    name={SettingID.THEME}
                    id={`theme-${value}`}
                    autoComplete="off"
                    checked={
                      normalizeTheme(settings[SettingID.THEME]?.value) === value
                    }
                    onChange={() =>
                      onUpdateSetting({ name: SettingID.THEME, value })
                    }
                  />
                  <label
                    className="btn btn-outline-primary"
                    htmlFor={`theme-${value}`}
                  >
                    {browser.i18n.getMessage(messageKey)}
                  </label>
                </React.Fragment>
              ))}
            </div>
          </div>
          <div className="mb-2">
            <SelectInput
              numSize={14}
              numStart={10}
              settingObject={settings[SettingID.SIZE_POPUP]}
              text={browser.i18n.getMessage('sizePopupText')}
              updateSetting={onUpdateSetting}
            />
            <SettingsTooltip hrefURL={'#size-of-popup'} />
          </div>
          <div className="mb-2">
            <SelectInput
              numSize={14}
              numStart={10}
              settingObject={settings[SettingID.SIZE_SETTING]}
              text={browser.i18n.getMessage('sizeSettingText')}
              updateSetting={onUpdateSetting}
            />
            <SettingsTooltip hrefURL={'#size-of-setting'} />
          </div>
          {isDesktop &&
            checkbox(
              SettingID.CONTEXT_MENUS,
              browser.i18n.getMessage('enableContextMenus'),
              '#enable-context-menus',
            )}
          {isDesktop &&
            checkbox(
              SettingID.DEBUG_MODE,
              browser.i18n.getMessage(SettingID.DEBUG_MODE),
              '#debug-mode',
              settings[SettingID.DEBUG_MODE].value && (
                <div className="alert alert-info">
                  <p>{browser.i18n.getMessage('openDebugMode')}</p>
                  <pre>
                    <b>
                      {(isFirefox(cache) &&
                        'about:devtools-toolbox?type=extension&id=') ||
                        (isChrome(cache) && `chrome://extensions/?id=`)}
                      {encodeURIComponent(browser.runtime.id)}
                    </b>
                  </pre>
                  {isChrome(cache) && (
                    <p>{browser.i18n.getMessage('chromeDebugMode')}</p>
                  )}
                  <p>
                    {browser.i18n.getMessage('consoleDebugMode')}.{' '}
                    {browser.i18n.getMessage('filterDebugMode')}
                  </p>
                  <p>
                    <b>CAD_</b>
                  </p>
                </div>
              ),
            )}
        </fieldset>
        <br />
        <br />
      </div>
    );
  }

  private setError(e: Error): void {
    this.setState({
      error: e.toString(),
      success: '',
    });
  }
}

const mapStateToProps = (state: State) => {
  const { settings, cache } = state;
  return {
    cache,
    settings,
  };
};

const mapDispatchToProps = (dispatch: Dispatch<ReduxAction>) => ({
  onUpdateSetting(newSetting: Setting) {
    dispatch(updateSetting(newSetting));
  },
  onUpdateSettings(newSettings: Setting[]) {
    dispatch(updateSettings(newSettings));
  },
  onResetButtonClick() {
    dispatch(resetSettings());
  },
});

export default connect(mapStateToProps, mapDispatchToProps)(Settings);
