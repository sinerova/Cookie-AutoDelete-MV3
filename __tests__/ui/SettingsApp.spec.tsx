/**
 * @jest-environment jsdom
 *
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */
import { act, fireEvent, screen } from '@testing-library/react';
import { initialState } from '../../src/redux/State';
import { SettingID } from '../../src/typings/Enums';
import { ReduxConstants } from '../../src/typings/ReduxConstants';
import App from '../../src/ui/settings/App';
import About from '../../src/ui/settings/components/About';
import ActivityLog from '../../src/ui/settings/components/ActivityLog';
import Welcome from '../../src/ui/settings/components/Welcome';
import ReleaseNotes from '../../src/ui/settings/ReleaseNotes.json';
import { CHROME, FIREFOX, renderWithStore } from './renderWithStore';

const byId = (id: string) => document.getElementById(id) as HTMLElement;
const textarea = (id: string) => byId(id) as HTMLTextAreaElement;
const h1 = () => document.querySelector('h1')?.textContent;

beforeEach(() => {
  window.history.replaceState(null, '', '#');
  document.documentElement.style.fontSize = '';
});

describe('settings page', () => {
  /** Renders the page and lets the host permission check settle. */
  const renderApp = async (options?: Parameters<typeof renderWithStore>[1]) => {
    const result = renderWithStore(<App />, options);
    await act(async () => undefined);
    return result;
  };

  it.each([
    ['#tabWelcome', 'tabWelcome', 'welcomeText'],
    ['#tabSettings', 'tabSettings', 'settingsText'],
    ['#tabExpressionList', 'tabExpressionList', 'expressionListText'],
    ['#tabCleanupLog', 'tabCleanupLog', 'cleanupLogText'],
    ['#tabAbout', 'tabAbout', 'aboutText'],
    ['#tabBogus', 'tabWelcome', 'welcomeText'],
    ['', 'tabWelcome', 'welcomeText'],
  ])('opens the tab named by the hash "%s"', async (hash, tab, title) => {
    window.history.replaceState(null, '', hash);
    await renderApp();
    expect(h1()).toBe(title);
    expect(document.querySelector('.pure-menu-selected')?.id).toBe(tab);
  });

  it('switches tabs from the sidebar without adding history entries', async () => {
    await renderApp();
    const { length } = window.history;

    fireEvent.click(byId('tabAbout'));
    expect(h1()).toBe('aboutText');
    expect(window.location.hash).toBe('#tabAbout');
    expect(byId('tabAbout').className).toContain('pure-menu-selected');
    expect(byId('tabWelcome').className).not.toContain('pure-menu-selected');

    fireEvent.click(byId('tabSettings'));
    expect(h1()).toBe('settingsText');
    expect(window.location.hash).toBe('#tabSettings');
    // replaceState, so Back leaves the page instead of stepping through tabs.
    expect(window.history.length).toBe(length);
  });

  it('applies the font size setting and follows changes to it', async () => {
    await renderApp({ settings: { [SettingID.SIZE_SETTING]: 12 } });
    expect(document.documentElement.style.fontSize).toBe('12px');

    fireEvent.click(byId('tabSettings'));
    fireEvent.change(byId(SettingID.SIZE_SETTING), { target: { value: '20' } });
    expect(document.documentElement.style.fontSize).toBe('20px');
  });

  it('toggles the mobile sidebar menu', async () => {
    await renderApp();
    const active = () =>
      ['layout', 'menu', 'menuLink'].map((id) =>
        byId(id).classList.contains('active'),
      );

    fireEvent.click(byId('menuLink'));
    expect(active()).toEqual([true, true, true]);
    fireEvent.click(byId('menuLink'));
    expect(active()).toEqual([false, false, false]);
    expect(byId('layout').className).toBe('layout');
  });
});

describe('Welcome', () => {
  const renderWelcome = () =>
    renderWithStore(<Welcome />, {
      state: { cookieDeletedCounterSession: 3, cookieDeletedCounterTotal: 42 },
    });

  it('shows the cleanup counters and the five latest releases', () => {
    renderWelcome();
    expect(screen.getByText('welcomeMessage:extensionName|3|42')).toBeTruthy();

    const { releases } = ReleaseNotes;
    expect(releases.length).toBeGreaterThan(5);
    const latest = releases.slice(0, 5);
    const texts = (selector: string) =>
      Array.from(document.querySelectorAll(selector), (el) => el.textContent);
    expect(texts('.col > span')).toEqual(latest.map((r) => r.version));
    expect(texts('.col li')).toEqual(latest.flatMap((r) => r.notes));
  });

  it('resets the counters', () => {
    const { dispatch } = renderWelcome();
    fireEvent.click(screen.getByTitle('resetCookieCounterText'));
    expect(dispatch).toHaveBeenCalledWith({
      type: ReduxConstants.RESET_COOKIE_DELETED_COUNTER,
    });
    expect(screen.getByText('welcomeMessage:extensionName|0|0')).toBeTruthy();
  });
});

describe('About', () => {
  const platformInfo = { arch: 'x86-64', os: 'linux' };

  it.each([
    [
      'Firefox',
      {
        ...FIREFOX,
        browserInfo: { buildID: '20250101' },
        browserVersion: '140.0',
        platformInfo,
      },
      '- OS: x86-64 Linux (Please add OS version on paste)\n- Browser Info: Firefox 140.0 (20250101)',
    ],
    [
      'Firefox without version details',
      { ...FIREFOX, platformInfo: { arch: 'arm', os: 'haiku' } },
      '- OS: arm haiku (Please add OS version on paste)\n- Browser Info: Firefox Unknown (unknown)',
    ],
    [
      'Chrome',
      CHROME,
      '- OS: Unknown Unknown (Please add OS version on paste)\n- Browser Info: Chrome (Please add version number on paste)',
    ],
  ])('describes the system on %s', (_, cache, system) => {
    renderWithStore(<About />, { state: { cache } });
    expect(textarea('debugInfo').value).toBe(
      `${system}\n- CookieAutoDelete Version: 4.1.2`,
    );
  });

  it('lists the settings in a fixed order', () => {
    renderWithStore(<About />, { settings: { [SettingID.CLEAN_DELAY]: 30 } });
    const lines = textarea('debugSettings').value.split('\n');
    expect(lines).toHaveLength(Object.keys(initialState.settings).length);
    expect(lines.slice(0, 2)).toEqual([
      '- activeMode: false',
      '- delayBeforeClean: 30',
    ]);
    expect(lines[lines.length - 1]).toBe('- debugMode: false');
  });

  describe('copy to clipboard', () => {
    const writeText = jest.fn();

    beforeAll(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText },
      });
    });

    afterAll(() => {
      delete (navigator as { clipboard?: unknown }).clipboard;
    });

    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    const copy = async (id: string) => {
      const buttons = screen.getAllByTitle('copyToClipboardText');
      fireEvent.click(buttons[id === 'debugInfo' ? 0 : 1]);
      // Let the clipboard promise settle.
      await act(async () => undefined);
      return byId(`copy-${id}`);
    };

    it.each([
      ['debugInfo', 'succeeds', true, 'text-success', 'copySuccessText'],
      ['debugSettings', 'fails', false, 'text-danger', 'copyFailedText'],
    ])(
      'copies #%s and shows that it %s for 5 s',
      async (id, _, ok, className, message) => {
        writeText.mockImplementation(() =>
          ok ? Promise.resolve() : Promise.reject(new Error('denied')),
        );
        renderWithStore(<About />);

        const status = await copy(id);
        expect(writeText).toHaveBeenCalledWith(textarea(id).value);
        expect(status.className).toBe(className);
        expect(status.innerText).toBe(message);

        jest.advanceTimersByTime(4999);
        expect(status.className).toBe(className);
        jest.advanceTimersByTime(1);
        expect(status.className).toBe('');
        expect(status.innerText).toBe('');
      },
    );

    it('restarts the 5 s when copied again', async () => {
      writeText.mockResolvedValue(undefined);
      renderWithStore(<About />);

      await copy('debugInfo');
      jest.advanceTimersByTime(3000);
      const status = await copy('debugInfo');
      jest.advanceTimersByTime(3000);
      expect(status.className).toBe('text-success');
      jest.advanceTimersByTime(2000);
      expect(status.className).toBe('');
    });
  });
});

describe('ActivityLog', () => {
  it('shows the cleanup log and clears it', () => {
    const { dispatch } = renderWithStore(<ActivityLog />, {
      state: {
        activityLog: [
          {
            dateTime: new Date(Date.UTC(2025, 0, 1)).toString(),
            recentlyCleaned: 0,
            siteDataCleaned: false,
            storeIds: {},
          },
        ],
      },
    });
    expect(h1()).toBe('cleanupLogText');
    expect(screen.queryByText(/noCleanupLogText/)).toBeNull();

    fireEvent.click(screen.getByText('clearLogsText'));
    expect(dispatch).toHaveBeenCalledWith({
      type: ReduxConstants.CLEAR_ACTIVITY_LOG,
    });
    expect(screen.getByText(/noCleanupLogText/)).toBeTruthy();
  });
});
