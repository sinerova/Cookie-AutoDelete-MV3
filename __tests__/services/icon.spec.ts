import {
  showCookieCount,
  updateGlobalIcon,
  updateIcon,
} from '../../src/services/icon';
import { fake, rule, stateWith, tab } from '../helpers';

const lists = { default: [rule('white.com'), rule('grey.com', 'GREY')] };
/** The files that icons were set to, and the details of one call to a mock. */
const icons = () =>
  (
    fake().action.setIcon.mock.calls as unknown as [
      { path: { 48: string }; tabId?: number },
    ][]
  ).map(([{ path, tabId }]) => [tabId, path[48].replace(/.*\//, '')]);
const last = (mock: jest.Mock) => mock.mock.calls.at(-1)?.[0];

beforeEach(() => {
  world.isChrome = true;
});

it.each([
  ['a white site', 'https://white.com', 3, 'WHITE', 'blue', ''],
  ['a grey site', 'https://grey.com', 3, 'GREY', '#e6a32e', '_yellow'],
  ['an unlisted site', 'https://other.com', 3, 'NO LIST', 'red', '_red'],
  [
    'an unlisted site without cookies',
    'https://other.com',
    0,
    'NO LIST',
    'blue',
    '',
  ],
  ['a blank tab', 'about:newtab', undefined, 'NO LIST', 'blue', ''],
])('shows the list of %s', async (_, url, count, list, color, suffix) => {
  const state = stateWith({ activeMode: true }, { lists });
  await updateIcon(state, tab(url), count);
  expect(last(fake().action.setBadgeBackgroundColor)).toEqual({
    color,
    tabId: 7,
  });
  expect(icons()).toEqual([[7, `icon_48${suffix}.png`]]);
  expect(last(fake().action.setTitle)).toEqual({
    tabId: 7,
    title: `Cookie AutoDelete 4.9 [${list}] (${count ?? 0})`,
  });
});

it('keeps the count in the title when it has no new one', async () => {
  fake().action.getTitle.mockResolvedValue('Cookie AutoDelete 4.9 [GREY] (5)');
  await updateIcon(stateWith({}, { lists }), tab('https://white.com'));
  expect(last(fake().action.setTitle)).toMatchObject({
    title: 'Cookie AutoDelete 4.9 [WHITE] (5)',
  });
});

it('can keep its default color, and is grey while cleaning is off', async () => {
  const page = tab('https://other.com');
  await updateIcon(
    stateWith({ activeMode: true, keepDefaultIcon: true }),
    page,
    3,
  );
  expect(icons()).toEqual([[7, 'icon_48.png']]);
  await updateIcon(stateWith(), page, 3);
  expect(icons()).toHaveLength(1);
  world.tabs = [page];
  await updateGlobalIcon(stateWith());
  expect(icons().slice(1)).toEqual([
    [undefined, 'icon_48_greyscale.png'],
    [7, 'icon_48_greyscale.png'],
  ]);
});

it('shows the number of cookies, or nothing for none', async () => {
  for (const count of [12, 0])
    await showCookieCount(stateWith(), tab('https://a.com'), count);
  expect(fake().action.setBadgeText.mock.calls).toEqual([
    [{ tabId: 7, text: '12' }],
    [{ tabId: 7, text: '' }],
  ]);
});

it('only has a title on Android', async () => {
  const state = stateWith({ activeMode: true }, { os: 'android' });
  await updateIcon(state, tab('https://a.com'), 3);
  await updateGlobalIcon(state);
  await showCookieCount(state, tab('https://a.com'), 3);
  expect(last(fake().action.setTitle).title).toBe('CAD 4.9 [NO LIST] (3)');
  expect(icons()).toEqual([]);
  expect(fake().action.setBadgeText).not.toHaveBeenCalled();
});

it.each([true, false])(
  'takes no notice of a tab that closes meanwhile (Chrome: %p)',
  async (isChrome) => {
    world.isChrome = isChrome;
    world.tabs = [tab('https://a.com')];
    const { action, runtime } = fake();
    const closed = new Error('No tab with id: 7.');
    const readError = jest.fn();
    Object.defineProperty(runtime, 'lastError', { get: readError });
    action.setBadgeText.mockRejectedValue(closed);
    action.setBadgeBackgroundColor.mockRejectedValue(closed);
    action.setTitle.mockRejectedValue(closed);
    action.setIcon.mockImplementation(
      async (details: object, callback?: () => void) => {
        // Firefox accepts no callback, and Chrome logs an error without one.
        expect(callback !== undefined).toBe(isChrome && 'tabId' in details);
        if (!isChrome && 'tabId' in details) throw closed;
        return callback?.();
      },
    );
    const state = stateWith({ activeMode: true });
    await updateIcon(state);
    await updateGlobalIcon(state);
    await showCookieCount(state, world.tabs[0], 1);
    expect(readError).toHaveBeenCalledTimes(isChrome ? 2 : 0);
  },
);
