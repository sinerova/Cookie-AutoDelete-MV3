// SPDX-License-Identifier: MIT
import { Fragment, type ReactNode, useState } from 'react';
import { type MessageKey, t } from '../../i18n';
import { isChrome, isFirefoxAndroid } from '../../services/browser';
import { cleanupSetting, SITE_DATA_TYPES } from '../../services/siteData';
import type { SettingOf, Settings as Values } from '../../settings';
import { FileButton, IconButton, LARGE } from '../components/Buttons';
import { Checkbox } from '../components/Checkbox';
import { downloadSettings } from '../files';
import { useAppState, useSend } from '../store';
import { Help } from './Help';
import { importSettings } from './importSettings';
import { useResult } from './useResult';

const useSettings = () => {
  const settings = useAppState((state) => state.settings);
  const send = useSend();
  const update = (changes: Partial<Values>) =>
    send({ settings: changes, type: 'updateSettings' });
  return [settings, update] as const;
};

interface RowProps {
  /** The heading of the documentation about the setting. */
  help: string;
  text: MessageKey;
}

const CheckboxRow = ({
  children,
  help,
  name,
  text,
}: RowProps & { children?: ReactNode; name: SettingOf<boolean> }) => {
  const [settings, update] = useSettings();
  return (
    <div className="mb-2">
      <span className="checkbox">
        <Checkbox
          checked={settings[name]}
          id={name}
          onToggle={() => update({ [name]: !settings[name] })}
          text={t(text)}
        />
      </span>
      <Help anchor={help} />
      {settings[name] && children}
    </div>
  );
};

const NumberRow = ({
  from,
  help,
  name,
  text,
  to,
  unit,
}: RowProps & {
  from: number;
  name: SettingOf<number>;
  to: number;
  unit?: MessageKey;
}) => {
  const [settings, update] = useSettings();
  return (
    <div className="mb-2">
      <select
        className="selectOptions form-select"
        id={name}
        onChange={(e) => update({ [name]: Number(e.target.value) })}
        style={{ minWidth: '5em', width: 'auto' }}
        value={settings[name]}
      >
        {Array.from({ length: to - from + 1 }, (_, i) => (
          <option key={i}>{from + i}</option>
        ))}
      </select>
      <label htmlFor={name}>
        {unit && `${t(unit)} `}
        {t(text)}
      </label>
      <Help anchor={help} />
    </div>
  );
};

const DelayRow = () => {
  const [{ delayBeforeClean }, update] = useSettings();
  // What is typed while it is not a valid delay.
  const [draft, setDraft] = useState<string>();
  return (
    <div className="mb-2">
      <input
        className="form-control w-auto"
        id="delayBeforeClean"
        max="2147483"
        min="1"
        onBlur={() => setDraft(undefined)}
        onChange={({ target }) => {
          setDraft(target.value);
          if (target.value !== '' && target.validity.valid)
            update({ delayBeforeClean: target.valueAsNumber });
        }}
        style={{ display: 'inline', margin: '0 5px' }}
        type="number"
        value={draft ?? delayBeforeClean}
      />
      <label htmlFor="delayBeforeClean">
        {t('secondsText')} {t('activeModeDelayText')}
      </label>
      <Help anchor="delay-before-automatic-cleaning" />
    </div>
  );
};

const THEMES = [
  { text: 'themeAutoText', theme: 'auto' },
  { text: 'themeLightText', theme: 'light' },
  { text: 'themeDarkText', theme: 'dark' },
] as const;

const ThemeRow = () => {
  const [settings, update] = useSettings();
  return (
    <div className="mb-2 d-flex align-items-center flex-wrap gap-2">
      <span id="themeLabel">{t('themeText')}</span>
      <div aria-labelledby="themeLabel" className="btn-group" role="radiogroup">
        {THEMES.map(({ text, theme }) => (
          <Fragment key={theme}>
            <input
              autoComplete="off"
              checked={settings.theme === theme}
              className="btn-check"
              id={`theme-${theme}`}
              name="theme"
              onChange={() => update({ theme })}
              type="radio"
            />
            <label
              className="btn btn-outline-primary"
              htmlFor={`theme-${theme}`}
            >
              {t(text)}
            </label>
          </Fragment>
        ))}
      </div>
    </div>
  );
};

/** How to see the debug messages. */
const DebugInfo = () => {
  const page = isChrome()
    ? 'chrome://extensions/?id='
    : 'about:devtools-toolbox?type=extension&id=';
  return (
    <div className="alert alert-info">
      <p>{t('openDebugMode')}</p>
      <pre>
        <b>{`${page}${encodeURIComponent(browser.runtime.id)}`}</b>
      </pre>
      {isChrome() && <p>{t('chromeDebugMode')}</p>}
      <p>
        {t('consoleDebugMode')}. {t('filterDebugMode')}
      </p>
      <p>
        <b>CAD_</b>
      </p>
    </div>
  );
};

const Group = ({
  children,
  title,
}: {
  children: ReactNode;
  title: MessageKey;
}) => (
  <fieldset>
    <legend>{t(title)}</legend>
    {children}
  </fieldset>
);

const SiteDataGroup = () => {
  const [{ siteDataEmptyOnEnable }] = useSettings();
  return (
    <Group title="settingGroupOtherBrowsing">
      <CheckboxRow
        help="clean-existing-data-for-newly-enabled-browsing-data-types"
        name="siteDataEmptyOnEnable"
        text="siteDataEmptyOnEnable"
      />
      {siteDataEmptyOnEnable ? (
        <div className="alert alert-warning">{t('browsingDataWarning')}</div>
      ) : (
        <div className="alert alert-danger">
          {t('browsingDataNoEmptyWarning')}
        </div>
      )}
      {SITE_DATA_TYPES.map((type) => (
        <CheckboxRow
          help="other-browsing-data-cleanup-options"
          key={type}
          name={cleanupSetting(type)}
          text={`${cleanupSetting(type)}Text`}
        />
      ))}
    </Group>
  );
};

const ExtensionGroup = ({ isAndroid }: { isAndroid: boolean }) => {
  const [settings] = useSettings();
  return (
    <Group title="settingGroupExtension">
      {!isAndroid && !isChrome() && (
        <>
          <div className="alert alert-warning">
            {t('containerSiteDataWarning')}
          </div>
          <CheckboxRow
            help="enable-support-for-firefoxs-container-tabs"
            name="contextualIdentities"
            text="contextualIdentitiesEnabledText"
          />
          {settings.contextualIdentities && (
            <CheckboxRow
              help="enable-automatic-removal-of-expression-list-when-its-container-is-removed"
              name="contextualIdentitiesAutoRemove"
              text="contextualIdentitiesAutoRemoveText"
            />
          )}
        </>
      )}
      <CheckboxRow
        help="enable-cleanup-log-and-counter"
        name="statLogging"
        text="enableCleanupLogText"
      >
        <div className="alert alert-warning">{t('noPrivateLogging')}</div>
      </CheckboxRow>
      {!isAndroid && (
        <CheckboxRow
          help="show-number-of-cookies-for-that-domain"
          name="showNumOfCookiesInIcon"
          text="showNumberOfCookiesInIconText"
        />
      )}
      {!isAndroid && settings.showNumOfCookiesInIcon && (
        <CheckboxRow
          help="keep-default-icon-on-all-list-types"
          name="keepDefaultIcon"
          text="keepDefaultIcon"
        />
      )}
      <CheckboxRow
        help="show-notification-after-automatic-cleanup"
        name="showNotificationAfterCleanup"
        text="notifyCookieCleanUpText"
      />
      <CheckboxRow
        help="show-notification-from-manual-site-data-cleanups"
        name="manualNotifications"
        text="manualNotificationsText"
      />
      <NumberRow
        from={1}
        help="duration-for-notifications"
        name="notificationOnScreen"
        text="notifyCookieCleanupDelayText"
        to={10}
        unit="secondsText"
      />
      <CheckboxRow
        help="enable-popup-when-new-version-is-released"
        name="enableNewVersionPopup"
        text="enableNewVersionPopup"
      />
      <ThemeRow />
      <NumberRow
        from={10}
        help="size-of-popup"
        name="sizePopup"
        text="sizePopupText"
        to={24}
      />
      <NumberRow
        from={10}
        help="size-of-setting"
        name="sizeSetting"
        text="sizeSettingText"
        to={24}
      />
      {!isAndroid && (
        <>
          <CheckboxRow
            help="enable-context-menus"
            name="contextMenus"
            text="enableContextMenus"
          />
          <CheckboxRow help="debug-mode" name="debugMode" text="debugMode">
            <DebugInfo />
          </CheckboxRow>
        </>
      )}
    </Group>
  );
};

export const Settings = () => {
  const [settings, update] = useSettings();
  const send = useSend();
  // Firefox for Android has no support for some of the options.
  const isAndroid = useAppState(({ os }) => isFirefoxAndroid(os));
  const [banners, setResult] = useResult();
  const showSuccess = (text: string) =>
    setResult({ success: `${t('successText')} ${text}` });
  const importFile = (file: File) =>
    void importSettings(file)
      .then((imported) => {
        update(imported);
        showSuccess(t('importCoreSettingsText'));
      })
      .catch((e: unknown) => setResult({ error: String(e) }));
  return (
    <div>
      <h1>{t('settingsText')}</h1>
      <br />
      <div className="row g-0 justify-content-between justify-content-md-start">
        <div className="col-7 col-md-auto">
          <IconButton
            className="btn-primary"
            icon="download"
            onClick={() => {
              const name = downloadSettings(settings);
              showSuccess(`${t('exportSettingsText')}: ${name}`);
            }}
            style={LARGE}
            text={t('exportSettingsText')}
            title={t('exportTitleTimestamp')}
          />
        </div>
        <div className="col-7 col-md-auto">
          <FileButton
            className="btn-info"
            icon="upload"
            onFile={importFile}
            style={LARGE}
            text={t('importCoreSettingsText')}
          />
        </div>
        <div className="col-7 col-md-auto">
          <IconButton
            className="btn-danger"
            icon="rotate-left"
            onClick={() => {
              send({ type: 'resetSettings' });
              showSuccess(t('defaultSettingsText'));
            }}
            style={LARGE}
            text={t('defaultSettingsText')}
          />
        </div>
      </div>
      <br />
      {banners}
      <Group title="settingGroupAutoClean">
        <CheckboxRow
          help="enable-automatic-cleaning"
          name="activeMode"
          text="activeModeText"
        />
        <DelayRow />
        <CheckboxRow
          help="enable-cleanup-for-discardedunloaded-tabs"
          name="discardedCleanup"
          text="cleanDiscardedText"
        />
        <CheckboxRow
          help="enable-cleanup-on-domain-change"
          name="domainChangeCleanup"
          text="cleanupDomainChangeText"
        />
        <CheckboxRow
          help="enable-greylist-cleanup-on-browser-restart"
          name="enableGreyListCleanup"
          text="enableGreyListCleanup"
        />
        <CheckboxRow
          help="clean-cookies-from-open-tabs-on-startup"
          name="cleanCookiesFromOpenTabsOnStartup"
          text="cookieCleanUpOnStartText"
        />
        <CheckboxRow
          help="clean-all-expired-cookies"
          name="cleanExpiredCookies"
          text="cleanExpiredCookiesText"
        />
      </Group>
      <hr />
      <Group title="settingGroupExpression">
        <div className="alert alert-info">
          {t('groupExpressionDefaultNotice', t('expressionListText'))}{' '}
          <Help anchor="default-expression-options" />
        </div>
      </Group>
      <hr />
      {!isAndroid && (
        <>
          <SiteDataGroup />
          <hr />
        </>
      )}
      <ExtensionGroup isAndroid={isAndroid} />
    </div>
  );
};
