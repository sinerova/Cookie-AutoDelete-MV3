import { onMenuClicked, updateMenus } from '../../src/services/menus';
import messages from '../../extension/_locales/en/messages.json';
import { cookie, fake, getState, settle, startStore, tab } from '../helpers';

interface Item {
  checked?: boolean;
  contexts: string[];
  id: string;
  parentId?: string;
  title?: string;
}
const items = () =>
  (fake().contextMenus.create.mock.calls as unknown as [Item][]).map(
    ([item]) => item,
  );
const click = async (
  menuItemId: string,
  details: object = {},
  page = tab('https://www.example.com/page'),
) => {
  const info = { menuItemId, pageUrl: page.url, ...details };
  await onMenuClicked(info as browser.contextMenus.OnClickData, page);
  await settle();
};
const lists = () =>
  Object.fromEntries(
    Object.entries(getState().lists).map(([id, list]) => [
      id,
      list.map(({ expression, listType }) => `${expression} ${listType}`),
    ]),
  );
const notification = () =>
  (
    fake().notifications.create.mock.calls.at(-1) as unknown as [
      string,
      { message: string },
    ]
  )[1].message;

beforeEach(() => {
  jest.useFakeTimers();
  startStore();
});

describe('creating the menus', () => {
  it('replaces them, each item with an id of its own in a parent that exists', async () => {
    await updateMenus();
    expect(fake().contextMenus.removeAll).toHaveBeenCalledTimes(1);
    const ids = items().map(({ id }) => id);
    expect(ids).toHaveLength(34);
    expect(new Set(ids).size).toBe(ids.length);
    items().forEach(({ parentId }, i) => {
      if (parentId) expect(ids.slice(0, i)).toContain(parentId);
    });
    for (const { title } of items())
      if (title) expect(Object.keys(messages)).toContain(title.split(':')[0]);
    // The browser fills in the selected text.
    expect(items().find(({ id }) => id === 'cad-parent-select-subs')).toEqual({
      contexts: ['selection'],
      id: 'cad-parent-select-subs',
      parentId: 'cad-parent-expression',
      title: 'contextMenusSelectedSubdomainText:%s',
    });
  });

  it('shows whether automatic cleaning is on', async () => {
    startStore({ activeMode: true });
    await updateMenus();
    expect(items().find(({ id }) => id === 'cad-active-mode')).toMatchObject({
      checked: true,
    });
  });

  it('only removes them when they are off, and leaves Android alone', async () => {
    startStore({ contextMenus: false });
    await updateMenus();
    expect(fake().contextMenus.removeAll).toHaveBeenCalledTimes(1);
    startStore({}, { os: 'android' });
    await updateMenus();
    expect(fake().contextMenus.removeAll).toHaveBeenCalledTimes(1);
    expect(items()).toEqual([]);
  });

  it('logs an item that the browser refuses', async () => {
    fake().runtime.lastError = { message: 'duplicate id' };
    fake().contextMenus.create.mockImplementationOnce(
      (_item: object, callback: () => void) => callback(),
    );
    await updateMenus();
    expect(takeErrors()).toEqual([expect.stringContaining('duplicate id')]);
  });
});

describe('adding expressions', () => {
  it.each([
    ['cad-page-add-white-domain', {}, ['example.com WHITE']],
    ['cad-page-add-grey-subs', {}, ['*.example.com GREY']],
    [
      'cad-link-add-white-subs',
      { linkUrl: 'https://sub.link.com/a' },
      ['*.sub.link.com WHITE'],
    ],
    [
      'cad-select-add-grey-domain',
      // On a link, and with several domains.
      { linkUrl: 'https://link.com', selectionText: ' a.com, b.com ' },
      ['a.com GREY', 'b.com GREY'],
    ],
  ])('%s', async (id, details, added) => {
    await click(id, details);
    expect(lists()).toEqual({ default: added });
  });

  it('uses the list of the container, and names it', async () => {
    startStore(
      { contextualIdentities: true },
      { containerNames: { 'firefox-container-1': 'Work' } },
    );
    const page = tab('https://a.com', { cookieStoreId: 'firefox-container-1' });
    await click('cad-page-add-white-domain', {}, page);
    expect(lists()).toEqual({ 'firefox-container-1': ['a.com WHITE'] });
    expect(notification()).toBe(
      'addNewExpressionNotification:a.com|WHITE|firefox-container-1 (Work)\naddNewExpressionNotificationIgnore',
    );
  });

  it('escapes a local directory, and says when there is no site', async () => {
    await click('cad-page-add-white-domain', {}, tab('file:///my-docs/a.html'));
    expect(lists()).toEqual({ default: ['file:///my\\-docs WHITE'] });
    await click('cad-page-add-white-subs', {}, tab('about:blank'));
    expect(notification()).toBe('addNewExpressionNotificationFailed');
  });
});

describe('the other items', () => {
  it('clean with and without open tabs', async () => {
    world.cookies = [cookie('open', 'a.com'), cookie('closed', 'b.com')];
    world.tabs = [tab('https://a.com')];
    await click('cad-clean');
    expect(world.cookies).toHaveLength(1);
    await click('cad-clean-open');
    expect(world.cookies).toHaveLength(0);
  });

  it('clean the site of the tab, or say that it is none', async () => {
    world.cookies = [cookie('a', 'example.com'), cookie('b', 'b.com')];
    await click('cad-clean-sitedata-Cookies');
    expect(world.cookies.map(({ name }) => name)).toEqual(['b']);
    const page = tab('about:blank', { title: 'Blank' });
    await click('cad-clean-sitedata-Cache', {}, page);
    expect(notification()).toBe(
      'manualCleanError:cacheText\n\nBlank\n\nabout:blank',
    );
  });

  it('switch automatic cleaning and open the settings', async () => {
    await click('cad-active-mode', { checked: true });
    expect(getState().settings.activeMode).toBe(true);
    await click('cad-settings');
    expect(fake().tabs.create).toHaveBeenCalledWith({
      index: 3,
      url: '/settings/settings.html#tabSettings',
    });
  });

  it('find the active tab when a click names none', async () => {
    world.cookies = [cookie('a', 'example.com')];
    world.tabs = [tab('https://example.com')];
    const info = { menuItemId: 'cad-clean-sitedata-Cookies' };
    await onMenuClicked(info as browser.contextMenus.OnClickData);
    expect(world.cookies).toEqual([]);
  });
});
