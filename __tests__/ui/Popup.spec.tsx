/** @jest-environment jsdom */
import { act, screen } from '@testing-library/react';
import * as manual from '../../src/services/manualCleanup';
import { Popup } from '../../src/ui/popup/Popup';
import { cookie, fake, rule, tab } from '../helpers';
import { byId, click, renderPage, texts, update } from './renderPage';

const show = (
  url = 'https://example.com/',
  settings = {},
  state = {},
  more = {},
) => renderPage(<Popup tab={tab(url, more)} />, settings, state);
const count = () => byId('CADCookieCount').textContent;
const flashes = () => byId('cleanButtonContainer').className;

beforeEach(() => {
  jest.useFakeTimers();
  document.documentElement.removeAttribute('style');
  jest.spyOn(window, 'close').mockImplementation(() => undefined);
});

describe('the site', () => {
  it('is named, with its container', async () => {
    const containerNames = { 'firefox-container-1': 'Work' };
    const settings = { contextualIdentities: true };
    const more = { cookieStoreId: 'firefox-container-1' };
    await show('https://www.a.com/', settings, { containerNames }, more);
    expect(texts('.col')).toEqual(['a.com (Work)']);
  });

  it.each([
    ['https://example.com/', ['example.com', '*.example.com']],
    [
      'https://sub.example.co.uk/',
      ['*.example.co.uk', 'sub.example.co.uk', '*.sub.example.co.uk'],
    ],
    ['http://192.168.0.1:8080/', ['192.168.0.1']],
    ['http://[2001:db8::1]/', ['2001:db8::1']],
    ['file:///home/user/page.html', ['file:///home/user']],
    ['about:newtab', []],
  ])('can be added to a list: %s', async (url, suggestions) => {
    await show(url);
    const rows = screen
      .queryAllByTitle('toGreyListText')
      .map((button) => button.closest('.row')?.firstElementChild?.textContent);
    expect(rows).toEqual(suggestions);
  });

  it.each([
    [false, { cookieStoreId: 'firefox-private' }, 'firefox-private'],
    [true, {}, 'private'],
    [true, { incognito: false }, 'default'],
  ])(
    'goes to the list of its window (Chrome: %p, %p): %s',
    async (isChrome, more, storeId) => {
      world.isChrome = isChrome;
      const { sent } = await show(
        'file:///my-docs/a.html',
        {},
        {},
        {
          incognito: true,
          ...more,
        },
      );
      await click('toWhiteListText');
      await click('toGreyListText');
      const expression = 'file:///my\\-docs';
      expect(sent()).toEqual(
        ['WHITE', 'GREY'].map((listType) => ({
          expressions: [{ expression, listType, storeId }],
          type: 'addExpressions',
        })),
      );
      expect(screen.getByDisplayValue(expression)).toBeTruthy();
    },
  );

  it('shows the expressions that match it', async () => {
    const lists = { default: [rule('*.example.com'), rule('other.org')] };
    await show('https://sub.example.com/', {}, { lists });
    expect(texts('textarea')).toEqual(['*.example.com']);
  });

  it('says when no expression matches it', async () => {
    const lists = { default: [rule('*')] };
    await show('about:newtab', {}, { lists });
    expect(screen.getByText('noRulesText')).toBeTruthy();
  });
});

describe('the cookie count', () => {
  const change = (domain: string) =>
    act(async () =>
      fake().cookies.onChanged.emit({ cookie: cookie('x', domain) }),
    );

  it('follows the cookies of the site, and no others', async () => {
    world.cookies = [cookie('a', 'example.com')];
    const { unmount } = await show();
    expect(count()).toBe('1');
    world.cookies.push(cookie('b', '.sub.example.com'));
    await change('other.com');
    expect(count()).toBe('1');
    await change('.sub.example.com');
    await update();
    expect(count()).toBe('2');
    unmount();
    fake().cookies.getAll.mockClear();
    await change('example.com');
    expect(fake().cookies.getAll).not.toHaveBeenCalled();
  });

  it.each([
    ['http://[::1]/', '[::1]'],
    ['file:///home/a.html', ''],
  ])('follows the cookies of %s', async (url, domain) => {
    await show(url);
    fake().cookies.getAll.mockClear();
    await change(domain);
    await update();
    expect(fake().cookies.getAll).toHaveBeenCalled();
  });

  it('counts once more at most for a burst of changes', async () => {
    const answers: (() => void)[] = [];
    fake().cookies.getAll.mockImplementation(async ({ domain }) => {
      if (domain === 'cad.invalid') return [];
      await new Promise<void>((resolve) => answers.push(resolve));
      return answers.map((_, i) => cookie(String(i), 'example.com'));
    });
    await show();
    for (let i = 0; i < 5; i++) await change('example.com');
    expect(answers).toHaveLength(1);
    answers[0]();
    await update();
    expect(count()).toBe('1');
    expect(answers).toHaveLength(2);
    answers[1]();
    await update();
    expect(count()).toBe('2');
    expect(answers).toHaveLength(2);
  });

  it('goes on after a failure', async () => {
    await show();
    fake().cookies.getAll.mockRejectedValueOnce(new Error('broken'));
    fake().cookies.getAll.mockRejectedValueOnce(new Error('broken'));
    await change('example.com');
    await update();
    expect(takeErrors()).toHaveLength(1);
    world.cookies = [cookie('a', 'example.com')];
    await change('example.com');
    await update();
    expect(count()).toBe('1');
  });
});

describe('the toolbar', () => {
  it('switches automatic cleaning and notifications', async () => {
    const { sent } = await show();
    await click('enableAutoDeleteText');
    await click('toggleNotificationText');
    expect(sent()).toEqual([
      { settings: { activeMode: true }, type: 'updateSettings' },
      {
        settings: { showNotificationAfterCleanup: false },
        type: 'updateSettings',
      },
    ]);
    expect(screen.getByTitle('disableAutoDeleteText').textContent).toBe(
      'autoDeleteEnabledText',
    );
    expect(screen.getByText('notificationDisabledText')).toBeTruthy();
  });

  it('cleans, and says so', async () => {
    const { sent } = await show();
    await click('cookieCleanupText');
    const options = { greyCleanup: false, ignoreOpenTabs: false };
    expect(sent()).toEqual([{ options, type: 'cleanUp' }]);
    expect(flashes()).toContain('successAnimated');
    jest.advanceTimersByTime(1500);
    expect(flashes()).not.toContain('Animated');
  });

  it.each([
    [false, { cookieStoreId: 'firefox-container-1' }],
    [true, {}],
  ])(
    'opens the settings next to the tab (Chrome: %p)',
    async (isChrome, more) => {
      world.isChrome = isChrome;
      await show('https://a.com/', {}, {}, more);
      await click('preferencesText');
      expect(fake().tabs.create).toHaveBeenCalledWith({
        ...more,
        index: 3,
        url: '/settings/settings.html#tabSettings',
      });
      expect(window.close).toHaveBeenCalled();
    },
  );
});

describe('the other ways to clean', () => {
  const toggle = () =>
    screen
      .getByText('dropdownAdditionalCleaningOptions')
      .closest('button') as HTMLElement;
  const isOpen = () => byId('cleanCollapse').classList.contains('show');

  it('open with a button, and close with any click', async () => {
    await show();
    for (const [element, open] of [
      [toggle(), true],
      [screen.getByText('extensionName'), false],
      [toggle(), true],
      [toggle(), false],
    ] as const) {
      await click(element);
      expect(isOpen()).toBe(open);
      expect(toggle().getAttribute('aria-expanded')).toBe(String(open));
    }
  });

  it('can ignore open tabs', async () => {
    const { sent } = await show();
    await click('cookieCleanupIgnoreOpenTabsText');
    const options = { greyCleanup: false, ignoreOpenTabs: true };
    expect(sent()).toEqual([{ options, type: 'cleanUp' }]);
  });

  it('clean one kind of data of the site, and show whether that worked', async () => {
    const clean = jest
      .spyOn(manual, 'cleanSiteOfTab')
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error('broken'))
      .mockResolvedValue(true);
    await show();
    const results = [];
    for (const what of manual.MANUAL_CLEANUPS) {
      await click(`manualCleanSiteData${what}Domain:example.com`);
      results.push(/(success|failure)Animated/.exec(flashes())?.[1]);
      jest.advanceTimersByTime(1500);
    }
    expect(clean.mock.calls.map(([, what]) => what)).toEqual([
      ...manual.MANUAL_CLEANUPS,
    ]);
    expect(results.slice(0, 4)).toEqual([
      'success',
      'failure',
      'failure',
      'success',
    ]);
    expect(takeErrors()).toHaveLength(1);
  });
});

it('has the size of the settings, and a width in Chrome', async () => {
  const { style } = document.documentElement;
  await show('https://a.com/', { sizePopup: 20 });
  expect([style.fontSize, style.minWidth]).toEqual(['20px', '']);
  world.isChrome = true;
  await show('https://a.com/', { sizePopup: 20 });
  expect(style.minWidth).toBe('780px');
});
