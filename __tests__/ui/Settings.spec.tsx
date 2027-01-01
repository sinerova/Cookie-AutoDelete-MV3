/** @jest-environment jsdom */
import { fireEvent, screen } from '@testing-library/react';
import { DEFAULT_SETTINGS, toStoredSettings } from '../../src/settings';
import * as files from '../../src/ui/files';
import { Settings } from '../../src/ui/settings/Settings';
import { banner, byId, chooseFile, click, renderPage } from './renderPage';

const updated = (settings: object) => ({ settings, type: 'updateSettings' });

describe('the options', () => {
  it.each([
    ['Firefox', false, 'linux', [true, true, true, true, true, 1]],
    ['Chrome', true, 'linux', [false, true, true, true, true, 2]],
    [
      'Firefox for Android',
      false,
      'android',
      [false, false, false, false, false, 0],
    ],
  ])('are those that work in %s', async (_, isChrome, os, shown) => {
    world.isChrome = isChrome;
    await renderPage(<Settings />, { debugMode: true }, { os });
    const debugInfo = screen.queryAllByText(
      /^(chrome:\/\/extensions\/\?id=|about:devtools-toolbox.*id=)cad%40example$|^chromeDebugMode$/,
    );
    expect([
      ...[
        'contextualIdentities',
        'cacheCleanup',
        'showNumOfCookiesInIcon',
        'keepDefaultIcon',
        'contextMenus',
      ].map((id) => Boolean(byId(id))),
      debugInfo.length,
    ]).toEqual(shown);
  });

  it('change with the setting that they depend on', async () => {
    const { sent } = await renderPage(<Settings />, {
      showNumOfCookiesInIcon: false,
    });
    expect(byId('contextualIdentitiesAutoRemove')).toBeNull();
    expect(byId('keepDefaultIcon')).toBeNull();
    expect(screen.getByText('browsingDataWarning')).toBeTruthy();
    await click(byId('contextualIdentities'));
    await click(byId('showNumOfCookiesInIcon'));
    await click(byId('siteDataEmptyOnEnable'));
    expect(sent()).toEqual([
      updated({ contextualIdentities: true }),
      updated({ showNumOfCookiesInIcon: true }),
      updated({ siteDataEmptyOnEnable: false }),
    ]);
    expect(byId('contextualIdentitiesAutoRemove')).not.toBeNull();
    expect(byId('keepDefaultIcon')).not.toBeNull();
    expect(screen.getByText('browsingDataNoEmptyWarning')).toBeTruthy();
  });

  it('cover every setting, each with its own control', async () => {
    const { sent } = await renderPage(<Settings />, {
      contextualIdentities: true,
    });
    // From the bottom: switching off a parent first would hide its children.
    const boxes = screen.getAllByRole('checkbox').reverse();
    for (const box of boxes) fireEvent.click(box);
    for (const select of screen.getAllByRole('combobox'))
      fireEvent.change(select, { target: { value: '10' } });
    const names = sent().flatMap((command) =>
      command.type === 'updateSettings' ? Object.keys(command.settings) : [],
    );
    expect(names).toEqual([...new Set(names)]);
    const others = ['delayBeforeClean', 'theme'];
    expect([...names, ...others].sort()).toEqual(
      Object.keys(DEFAULT_SETTINGS).sort(),
    );
  });

  it('say in which unit the duration of notifications is', async () => {
    await renderPage(<Settings />);
    const label = 'secondsText notifyCookieCleanupDelayText';
    const select = screen.getByLabelText<HTMLSelectElement>(label);
    expect(Array.from(select.options, (o) => o.value)).toEqual(
      Array.from({ length: 10 }, (_, i) => String(i + 1)),
    );
    expect(select.value).toBe('3');
  });

  it('have the themes as radio buttons', async () => {
    const { getState } = await renderPage(<Settings />);
    for (const theme of ['light', 'dark', 'auto']) {
      await click(byId(`theme-${theme}`));
      expect(getState().settings.theme).toBe(theme);
      expect((byId(`theme-${theme}`) as HTMLInputElement).checked).toBe(true);
    }
  });
});

it('sends a valid delay, and keeps another one only while it is typed', async () => {
  const { sent } = await renderPage(<Settings />);
  const delay = byId('delayBeforeClean') as HTMLInputElement;
  for (const value of ['30', '0', '9999999', '']) {
    fireEvent.input(delay, { target: { value } });
    expect(delay.value).toBe(value);
  }
  expect(sent()).toEqual([updated({ delayBeforeClean: 30 })]);
  fireEvent.blur(delay);
  expect(delay.value).toBe('30');
});

it('resets the settings, and says so until the banner is clicked', async () => {
  const { sent } = await renderPage(<Settings />, { activeMode: true });
  await click('defaultSettingsText');
  expect(sent()).toEqual([{ type: 'resetSettings' }]);
  expect(banner('success')).toBe('successText defaultSettingsText');
  await click(screen.getByText('successText defaultSettingsText'));
  expect(banner('success')).toBeUndefined();
});

it('exports the settings in the form of every version', async () => {
  const download = jest
    .spyOn(files, 'downloadJson')
    .mockReturnValue('settings.json');
  jest
    .spyOn(files, 'downloadSettings')
    .mockImplementation((settings) =>
      files.downloadJson(
        { settings: toStoredSettings(settings) },
        'CoreSettings',
      ),
    );
  await renderPage(<Settings />);
  await click('exportTitleTimestamp');
  const data = download.mock.calls[0][0] as { settings: object[] };
  expect(data.settings).toContainEqual({ name: 'theme', value: 'auto' });
  expect(banner('success')).toBe(
    'successText exportSettingsText: settings.json',
  );
});

describe('importing settings', () => {
  const exported = (...settings: object[]) => JSON.stringify({ settings });

  it('reads a file, also one of an older version', async () => {
    const { sent } = await renderPage(<Settings />);
    await chooseFile(
      'importCoreSettingsText',
      exported(
        { name: 'activeMode', value: true },
        { name: 'delayBeforeClean', value: '60' },
        { name: 'pluginDataCleanup', value: true },
      ),
    );
    expect(sent()).toEqual([
      updated({ activeMode: true, delayBeforeClean: 60 }),
    ]);
    expect(banner('success')).toBe('successText importCoreSettingsText');
  });

  it.each([
    [
      'has an unknown setting',
      exported(
        { name: 'bogus', value: 1 },
        { name: 'activeMode', value: true },
      ),
      'file.json',
      'Error: importCoreSettingsFailed:  bogus',
    ],
    [
      'has an entry that is no setting',
      JSON.stringify({
        settings: [
          ['siteDataEmptyOnEnable', false],
          { name: 'localStorageCleanup', value: true },
        ],
      }),
      'file.json',
      'Error: importFileValidationFailed:  ["siteDataEmptyOnEnable",false]',
    ],
    [
      'has a value of the wrong type',
      exported({ name: 'cacheCleanup', value: 'false' }),
      'file.json',
      'Error: importFileValidationFailed:  cacheCleanup ("false")',
    ],
    [
      'has no settings',
      '{}',
      'file.json',
      "Error: importFileValidationFailed. importMissingKey 'settings': file.json",
    ],
    [
      'is not valid JSON',
      '{',
      'file.json',
      expect.stringMatching(/^SyntaxError/),
    ],
    [
      'is not a JSON file',
      'x',
      'notes.txt',
      'Error: importFileTypeInvalid:  notes.txt (text/plain)',
    ],
  ])('changes nothing when the file %s', async (_, content, name, error) => {
    const { sent } = await renderPage(<Settings />);
    const type = name.endsWith('txt') ? 'text/plain' : 'application/json';
    await chooseFile('importCoreSettingsText', content, name, type);
    expect(banner('danger')).toEqual(error);
    expect(banner('success')).toBeUndefined();
    expect(sent()).toEqual([]);
  });
});
