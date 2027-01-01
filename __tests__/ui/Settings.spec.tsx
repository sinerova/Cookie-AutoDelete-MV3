/**
 * @jest-environment jsdom
 *
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */
import { fireEvent, screen } from '@testing-library/react';
import { OBSOLETE_SETTINGS } from '../../src/redux/Migrate';
import { initialState } from '../../src/redux/State';
import type { SettingID } from '../../src/typings/Enums';
import Settings from '../../src/ui/settings/components/Settings';
import * as UILibs from '../../src/ui/UILibs';
import { ANDROID, CHROME, FIREFOX, renderWithStore } from './renderWithStore';

const download = jest
  .spyOn(UILibs, 'downloadObjectAsJSON')
  .mockReturnValue('CAD_CoreSettings.json');

// Checkboxes and selects use the setting name as their id.
const byId = (id: string) => document.getElementById(id);
const updated = (name: string, value: Setting['value']) => ({
  payload: { name, value },
  type: 'UPDATE_SETTING',
});
const banner = (kind: 'danger' | 'success') =>
  document.querySelector(`.alertPreWrap.alert-${kind}`)?.textContent;
/** Waits for a banner that appears once FileReader is done. */
const findBanner = async (kind: 'danger' | 'success') =>
  (
    await screen.findByText(
      (_, el) => el?.matches(`.alertPreWrap.alert-${kind}`) ?? false,
    )
  ).textContent;

describe('platform options', () => {
  beforeAll(() => {
    global.browser.runtime.id = 'cad@example';
  });

  afterAll(() => {
    delete global.browser.runtime.id;
  });

  it.each([
    [
      'Firefox',
      FIREFOX,
      {
        containers: true,
        siteData: true,
        cookieCountIcon: true,
        keepDefaultIcon: true,
        contextMenus: true,
        debugInfo: 'about:devtools-toolbox?type=extension&id=cad%40example',
        chromeDebugNote: false,
      },
    ],
    [
      'Chrome',
      CHROME,
      {
        containers: false,
        siteData: true,
        cookieCountIcon: true,
        keepDefaultIcon: true,
        contextMenus: true,
        debugInfo: 'chrome://extensions/?id=cad%40example',
        chromeDebugNote: true,
      },
    ],
    [
      'Firefox for Android',
      ANDROID,
      {
        containers: false,
        siteData: false,
        cookieCountIcon: false,
        keepDefaultIcon: false,
        contextMenus: false,
        debugInfo: undefined,
        chromeDebugNote: false,
      },
    ],
  ])('%s shows only the options it supports', (_, cache, shown) => {
    renderWithStore(<Settings />, {
      state: { cache },
      settings: { debugMode: true },
    });
    const has = (id: SettingID) => byId(id) !== null;
    expect({
      containers: has('contextualIdentities'),
      siteData: has('cacheCleanup'),
      cookieCountIcon: has('showNumOfCookiesInIcon'),
      keepDefaultIcon: has('keepDefaultIcon'),
      contextMenus: has('contextMenus'),
      debugInfo: document.querySelector('pre')?.textContent,
      chromeDebugNote: screen.queryByText('chromeDebugMode') !== null,
    }).toEqual(shown);
  });
});

describe('controls', () => {
  it('sends checkbox changes and shows the options that depend on them', () => {
    const { dispatch } = renderWithStore(<Settings />, {
      settings: { showNumOfCookiesInIcon: false },
    });
    expect(byId('contextualIdentitiesAutoRemove')).toBeNull();
    expect(byId('keepDefaultIcon')).toBeNull();
    expect(screen.getByText('browsingDataWarning').className).toContain(
      'alert-warning',
    );

    fireEvent.click(byId('contextualIdentities') as HTMLElement);
    fireEvent.click(byId('showNumOfCookiesInIcon') as HTMLElement);
    fireEvent.click(byId('siteDataEmptyOnEnable') as HTMLElement);
    expect(dispatch.mock.calls).toEqual([
      [updated('contextualIdentities', true)],
      [updated('showNumOfCookiesInIcon', true)],
      [updated('siteDataEmptyOnEnable', false)],
    ]);
    expect(byId('contextualIdentitiesAutoRemove')).not.toBeNull();
    expect(byId('keepDefaultIcon')).not.toBeNull();
    expect(screen.getByText('browsingDataNoEmptyWarning').className).toContain(
      'alert-danger',
    );
  });

  it('wires every checkbox and select to its own setting', () => {
    const { dispatch } = renderWithStore(<Settings />);
    // Bottom up: turning off a parent option first would hide its children.
    const boxes = Array.from(
      document.querySelectorAll('[role="checkbox"]'),
    ).reverse();
    const selects = Array.from(document.querySelectorAll('select'));
    boxes.forEach((box) => fireEvent.click(box));
    selects.forEach((select) =>
      fireEvent.change(select, { target: { value: '10' } }),
    );
    expect(dispatch.mock.calls).toEqual([
      ...boxes.map(({ id }) => [updated(id, !initialState.settings[id].value)]),
      ...selects.map(({ id }) => [updated(id, 10)]),
    ]);
  });

  it('switches the theme with the radio buttons', () => {
    const { dispatch } = renderWithStore(<Settings />);
    const checked = () =>
      ['auto', 'light', 'dark'].filter(
        (value) => (byId(`theme-${value}`) as HTMLInputElement).checked,
      );
    expect(checked()).toEqual(['auto']);

    for (const value of ['light', 'dark', 'auto']) {
      fireEvent.click(byId(`theme-${value}`) as HTMLElement);
      expect(dispatch).toHaveBeenLastCalledWith(updated('theme', value));
      expect(checked()).toEqual([value]);
    }
  });

  it('sends a valid delay and keeps an out-of-range draft until blur', () => {
    const { dispatch } = renderWithStore(<Settings />);
    const delay = byId('delayBeforeClean') as HTMLInputElement;
    expect(delay.value).toBe('15');

    fireEvent.input(delay, { target: { value: '30' } });
    expect(dispatch).toHaveBeenCalledWith(updated('delayBeforeClean', 30));

    dispatch.mockClear();
    for (const value of ['0', '9999999']) {
      fireEvent.input(delay, { target: { value } });
      expect(delay.value).toBe(value);
    }
    expect(dispatch).not.toHaveBeenCalled();

    fireEvent.blur(delay);
    expect(delay.value).toBe('30');
  });

  it('resets the settings and says so until the banner is clicked', () => {
    const { dispatch } = renderWithStore(<Settings />, {
      settings: { activeMode: true },
    });
    fireEvent.click(screen.getByTitle('defaultSettingsText'));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'RESET_SETTINGS',
    });
    expect(byId('activeMode')?.getAttribute('aria-checked')).toBe('false');
    expect(banner('success')).toBe('successText defaultSettingsText');

    fireEvent.click(
      document.querySelector('.alert-success.alertPreWrap') as HTMLElement,
    );
    expect(banner('success')).toBeUndefined();
  });

  it('exports the settings', () => {
    const { store } = renderWithStore(<Settings />);
    fireEvent.click(screen.getByTitle('exportTitleTimestamp'));
    expect(download).toHaveBeenCalledWith(
      { settings: Object.values(store.getState().settings) },
      'CoreSettings',
    );
    expect(banner('success')).toBe(
      'successText exportSettingsText: CAD_CoreSettings.json',
    );
  });
});

describe('importing settings', () => {
  const importFile = (
    content: string,
    name = 'settings.json',
    type = 'application/json',
  ) => {
    const input = screen
      .getByTitle('importCoreSettingsText')
      .querySelector('input') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File([content], name, { type })] },
    });
  };
  const exported = (...settings: { name: string; value: unknown }[]) =>
    JSON.stringify({ settings });

  it('applies only the settings that changed', async () => {
    const { dispatch } = renderWithStore(<Settings />);
    importFile(
      exported(
        ...Object.values(initialState.settings),
        { name: 'activeMode', value: true },
        { name: 'delayBeforeClean', value: 60 },
      ),
    );
    expect(await findBanner('success')).toBe(
      'successText importCoreSettingsText',
    );
    expect(dispatch.mock.calls).toEqual([
      [
        {
          type: 'UPDATE_SETTINGS',
          payload: [
            { name: 'activeMode', value: true },
            { name: 'delayBeforeClean', value: 60 },
          ],
        },
      ],
    ]);
  });

  it('skips the settings older versions had', async () => {
    const { dispatch } = renderWithStore(<Settings />);
    importFile(
      exported(...OBSOLETE_SETTINGS.map((name) => ({ name, value: true })), {
        name: 'activeMode',
        value: true,
      }),
    );
    expect(await findBanner('success')).toBe(
      'successText importCoreSettingsText',
    );
    expect(dispatch.mock.calls).toEqual([
      [
        {
          type: 'UPDATE_SETTINGS',
          payload: [{ name: 'activeMode', value: true }],
        },
      ],
    ]);
  });

  it.each([
    [
      'has an unknown setting',
      exported(
        { name: 'bogus', value: 1 },
        { name: 'activeMode', value: true },
      ),
      'settings.json',
      'application/json',
      'Error: importCoreSettingsFailed:  bogus',
    ],
    [
      'has a value of the wrong type',
      exported(
        { name: 'cacheCleanup', value: 'false' },
        { name: 'activeMode', value: true },
      ),
      'settings.json',
      'application/json',
      'Error: importFileValidationFailed:  cacheCleanup ("false")',
    ],
    [
      'has no settings list',
      '{}',
      'settings.json',
      'application/json',
      "Error: importFileValidationFailed. importMissingKey 'settings': settings.json",
    ],
    [
      'is not valid JSON',
      '{',
      'settings.json',
      'application/json',
      expect.stringMatching(/^SyntaxError: /),
    ],
    [
      'is not a JSON file',
      'x',
      'notes.txt',
      'text/plain',
      'Error: importFileTypeInvalid:  notes.txt (text/plain)',
    ],
  ])(
    'changes nothing when the file %s',
    async (_, content, name, type, error) => {
      const { dispatch } = renderWithStore(<Settings />);
      importFile(content, name, type);
      expect(await findBanner('danger')).toEqual(error);
      expect(banner('success')).toBeUndefined();
      expect(dispatch).not.toHaveBeenCalled();
    },
  );
});
