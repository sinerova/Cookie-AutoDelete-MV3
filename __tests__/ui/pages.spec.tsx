/** @jest-environment jsdom */
import { act, fireEvent, screen } from '@testing-library/react';
import { createStore } from '../../src/store';
import { Checkbox } from '../../src/ui/components/Checkbox';
import { ErrorBoundary } from '../../src/ui/components/ErrorBoundary';
import { HostPermissionBanner } from '../../src/ui/components/HostPermissionBanner';
import * as files from '../../src/ui/files';
import { About } from '../../src/ui/settings/About';
import { releases } from '../../src/ui/settings/ReleaseNotes.json';
import { SettingsPage } from '../../src/ui/settings/SettingsPage';
import { Welcome } from '../../src/ui/settings/Welcome';
import { fake, rule, stateWith } from '../helpers';
import { byId, click, renderPage, texts } from './renderPage';

beforeEach(() => {
  window.history.replaceState(null, '', '#');
});

describe('the settings page', () => {
  it.each([
    ['#tabWelcome', 'tabWelcome', 'welcomeText'],
    ['#tabSettings', 'tabSettings', 'settingsText'],
    ['#tabExpressionList', 'tabExpressionList', 'expressionListText'],
    ['#tabCleanupLog', 'tabCleanupLog', 'cleanupLogText'],
    ['#tabAbout', 'tabAbout', 'aboutText'],
    ['#tabBogus', 'tabWelcome', 'welcomeText'],
  ])('opens the tab in the URL: %s', async (hash, id, title) => {
    window.history.replaceState(null, '', hash);
    await renderPage(<SettingsPage />);
    expect(texts('h1')).toEqual([title]);
    expect(document.querySelector('.pure-menu-selected')?.id).toBe(id);
  });

  it('switches tabs without adding to the history', async () => {
    await renderPage(<SettingsPage />);
    const { length } = window.history;
    await click(byId('tabAbout'));
    expect(texts('h1')).toEqual(['aboutText']);
    expect(window.location.hash).toBe('#tabAbout');
    expect(window.history.length).toBe(length);
  });

  it('follows the font size of the settings, and toggles its menu', async () => {
    await renderPage(<SettingsPage />, { sizeSetting: 12 });
    const { style } = document.documentElement;
    expect(style.fontSize).toBe('12px');
    await click(byId('tabSettings'));
    fireEvent.change(byId('sizeSetting'), { target: { value: '20' } });
    expect(style.fontSize).toBe('20px');
    await click(byId('menuLink'));
    expect(byId('layout').className).toBe('layout active');
  });

  it('clears the cleanup log', async () => {
    window.history.replaceState(null, '', '#tabCleanupLog');
    const { sent } = await renderPage(<SettingsPage />);
    await click('clearLogsText');
    expect(sent()).toEqual([{ type: 'clearActivities' }]);
  });
});

it('the welcome page has the counters and the latest releases', async () => {
  const { sent } = await renderPage(
    <Welcome />,
    {},
    {
      cookieDeletedCounterSession: 3,
      cookieDeletedCounterTotal: 42,
    },
  );
  expect(screen.getByText('welcomeMessage:extensionName|3|42')).toBeTruthy();
  const latest = releases.slice(0, 5);
  expect(texts('.col > b')).toEqual(latest.map(({ version }) => version));
  expect(texts('.col li')).toEqual(latest.flatMap(({ notes }) => notes));
  await click('resetCookieCounterText');
  expect(sent()).toEqual([{ type: 'resetCounters' }]);
});

describe('the about page', () => {
  const text = (id: string) => (byId(id) as HTMLTextAreaElement).value;

  it.each([
    [false, 'linux', 'Linux', 'Firefox 140.0 (20250101)'],
    [true, 'haiku', 'haiku', 'Chrome (Please add version number on paste)'],
  ])(
    'describes the system (Chrome: %p, %s)',
    async (isChrome, os, name, info) => {
      Object.assign(world, { isChrome, os });
      await renderPage(<About />);
      expect(text('debugInfo').split('\n')).toEqual([
        `- OS: x86-64 ${name} (Please add OS version on paste)`,
        `- Browser Info: ${info}`,
        '- CookieAutoDelete Version: 4.9',
      ]);
    },
  );

  it('lists the settings in the order of their page', async () => {
    await renderPage(<About />, { delayBeforeClean: 30 });
    const lines = text('debugSettings').split('\n');
    expect(lines.slice(0, 2)).toEqual([
      '- activeMode: false',
      '- delayBeforeClean: 30',
    ]);
    expect(lines.at(-1)).toBe('- debugMode: false');
  });

  it.each([
    ['copySuccessText', () => Promise.resolve()],
    ['copyFailedText', () => Promise.reject(new Error('denied'))],
  ])('copies a text and shows %s for 5 s', async (message, writeText) => {
    jest.useFakeTimers();
    const clipboard = { writeText: jest.fn(writeText) };
    Object.assign(navigator, { clipboard });
    await renderPage(<About />);
    await click(screen.getAllByTitle('copyToClipboardText')[1]);
    expect(clipboard.writeText).toHaveBeenCalledWith(text('debugSettings'));
    expect(screen.getByText(message)).toBeTruthy();
    act(() => jest.advanceTimersByTime(4999));
    expect(screen.queryByText(message)).not.toBeNull();
    act(() => jest.advanceTimersByTime(1));
    expect(screen.queryByText(message)).toBeNull();
  });
});

describe('a page that fails', () => {
  const error = new Error('boom');
  const Broken = () => {
    throw error;
  };
  const show = async () => {
    const lists = { default: [rule('a.com')] };
    const page = await renderPage(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
      {},
      { lists },
    );
    expect(takeErrors()).not.toEqual([]);
    return page;
  };

  it('shows the error, and can still export everything', async () => {
    const download = jest.spyOn(files, 'downloadJson').mockReturnValue('');
    const settings = jest.spyOn(files, 'downloadSettings').mockReturnValue('');
    const { getState } = await show();
    expect(screen.getByRole('alert').textContent).toContain('Error: boom');
    expect(texts('details')).toEqual([error.stack]);
    await click(screen.getByText('exportSettingsText'));
    await click(screen.getByText('exportURLSText'));
    expect(settings).toHaveBeenCalledWith(getState().settings);
    expect(download).toHaveBeenCalledWith(getState().lists, 'Expressions');
  });

  it('can reset the extension', async () => {
    fake().storage.local.data.state = '{}';
    const { sent } = await show();
    await click('resetExtensionDataText');
    expect(fake().storage.local.data).toEqual({});
    expect(sent()).toEqual([{ type: 'resetAll' }]);
    expect(fake().runtime.reload).toHaveBeenCalledTimes(1);
  });
});

it('asks for the access to sites only while it is missing', async () => {
  const { container, unmount } = await renderPage(<HostPermissionBanner />);
  expect(container.innerHTML).toBe('');
  unmount();
  fake().permissions.contains.mockResolvedValue(false);
  await renderPage(<HostPermissionBanner />);
  await click(screen.getByText('hostPermissionGrantText'));
  expect(fake().permissions.request).toHaveBeenCalledWith({
    origins: ['<all_urls>'],
  });
  expect(screen.queryByRole('alert')).toBeNull();
});

it('a checkbox has a name and works with the keyboard', async () => {
  const onToggle = jest.fn();
  await renderPage(
    <Checkbox checked={false} id="box" onToggle={onToggle} text="Keep" />,
  );
  const box = screen.getByRole('checkbox', { name: 'Keep' });
  fireEvent.click(box);
  // False when the page does not scroll, or do anything else of its own.
  expect(fireEvent.keyDown(box, { key: ' ' })).toBe(false);
  expect(fireEvent.keyDown(box, { key: 'Enter' })).toBe(false);
  expect(fireEvent.keyDown(box, { key: 'a' })).toBe(true);
  expect(onToggle).toHaveBeenCalledTimes(3);
});

it('downloads a dated JSON file, and frees its memory', () => {
  jest.useFakeTimers({ now: new Date('2020-05-08 01:23:45') });
  const createObjectURL = jest.fn(() => 'blob:x');
  const revokeObjectURL = jest.fn();
  Object.assign(URL, { createObjectURL, revokeObjectURL });
  jest
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => undefined);
  expect(files.downloadJson({ a: 1 }, 'Test')).toBe(
    'CAD_Test_2020-05-08_01.23.45.json',
  );
  jest.advanceTimersByTime(1000);
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:x');
});

describe('the theme', () => {
  const setUp = (cached: string | undefined, isDark: boolean) => {
    if (cached) window.localStorage.setItem('cadTheme', cached);
    const system = { addEventListener: jest.fn(), matches: isDark };
    Object.assign(window, { matchMedia: () => system });
    let theme!: typeof import('../../src/ui/theme');
    jest.isolateModules(() => {
      theme = require('../../src/ui/theme');
    });
    theme.initTheme();
    const changeSystem = (matches: boolean) => {
      system.matches = matches;
      system.addEventListener.mock.calls[0][1]();
    };
    return { ...theme, changeSystem };
  };
  const shown = () => document.documentElement.dataset.bsTheme;

  it.each([
    ['auto', false, 'light', 'dark'],
    ['light', false, 'light', 'light'],
    ['sepia', true, 'dark', 'dark'],
  ])(
    'starts with the last one, and follows the system if it is %s',
    (cached, isDark, first, dark) => {
      const { changeSystem } = setUp(cached, isDark);
      expect(shown()).toBe(first);
      changeSystem(true);
      expect(shown()).toBe(dark);
    },
  );

  it('follows the settings, and remembers them for the next start', () => {
    const { followTheme } = setUp('auto', false);
    const store = createStore(stateWith({ theme: 'dark' }));
    followTheme({ ...store, send: () => undefined });
    expect(shown()).toBe('dark');
    store.dispatch({ settings: { theme: 'light' }, type: 'updateSettings' });
    expect(shown()).toBe('light');
    expect(window.localStorage.getItem('cadTheme')).toBe('light');
  });

  it('works when it cannot remember them', () => {
    const fail = () => {
      throw new Error('The operation is insecure.');
    };
    const mocks = [
      jest.spyOn(Storage.prototype, 'getItem').mockImplementation(fail),
      jest.spyOn(Storage.prototype, 'setItem').mockImplementation(fail),
    ];
    const { followTheme } = setUp(undefined, false);
    expect(shown()).toBe('light');
    const store = createStore(stateWith({ theme: 'dark' }));
    followTheme({ ...store, send: () => undefined });
    expect(shown()).toBe('dark');
    for (const mock of mocks) mock.mockRestore();
  });
});
