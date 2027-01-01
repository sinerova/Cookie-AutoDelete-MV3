/** @jest-environment jsdom */
import { fireEvent, screen } from '@testing-library/react';
import { MARKER_COOKIE } from '../../src/services/cookies';
import type { Expression, ListType } from '../../src/types';
import { ExpressionOptions } from '../../src/ui/components/ExpressionOptions';
import * as files from '../../src/ui/files';
import { Expressions } from '../../src/ui/settings/Expressions';
import { cookie, fake, rule } from '../helpers';
import {
  banner,
  byId,
  chooseFile,
  click,
  renderPage,
  texts,
  update,
} from './renderPage';

const added = (...expressions: object[]) => ({
  expressions,
  type: 'addExpressions',
});
const updated = (expression: object) => ({
  expression,
  type: 'updateExpression',
});
const draft = (expression: string, listType: ListType = 'WHITE') => ({
  expression,
  listType,
  storeId: 'default',
});
const open = (...rules: Expression[]) =>
  renderPage(
    <Expressions />,
    {},
    { lists: rules.length > 0 ? { default: rules } : {} },
  );
const field = () => byId('formText') as HTMLInputElement;
const type = async (value: string) => {
  fireEvent.input(field(), { target: { value } });
  await update();
};
/** The expressions that the table shows, in order. */
const shown = () => texts('.expressionTable textarea');

describe('adding expressions', () => {
  const enter = (options = {}) =>
    fireEvent.keyUp(field(), { key: 'Enter', ...options });
  it.each<[string, ListType, () => unknown]>([
    ['Enter', 'WHITE', enter],
    ['Shift+Enter', 'GREY', () => enter({ shiftKey: true })],
    ['the White button', 'WHITE', () => click('toWhiteListText')],
    ['the Grey button', 'GREY', () => click('toGreyListText')],
  ])('%s adds a %s expression', async (_, listType, submit) => {
    const { sent } = await open();
    await type('example.com');
    await submit();
    await update();
    expect(sent()).toEqual([added(draft('example.com', listType))]);
    expect(field().value).toBe('');
    expect(shown()).toEqual(['example.com']);
    expect(banner('success')).toBe(
      `inputAddSuccess:1|${listType.toLowerCase()}ListWordText\n- example.com`,
    );
  });

  it('adds a list, except for what is invalid in it', async () => {
    const { sent } = await open();
    await type('good.com, bad host, /a{1, 3}\\.b\\.com/, bad/,');
    await click('toWhiteListText');
    expect(sent()).toEqual([
      added(draft('good.com'), draft('/a{1,3}\\.b\\.com/')),
    ]);
    // That stays, to correct it.
    expect(field().value).toBe('bad host, bad/');
    expect(banner('danger')).toBe(
      'invalidNewExpressions\n- bad host -> inputErrorSpace\n- bad/ -> inputErrorSlashEndMissingStart',
    );
    await click(screen.getByText(/^invalidNewExpressions/));
    expect(banner('danger')).toBeUndefined();
    expect(banner('success')).toMatch(/^inputAddSuccess/);
  });
});

it('adds nothing of a regular expression that is not finished', async () => {
  const { sent } = await open();
  await type('/foo,bar.com');
  await click('toWhiteListText');
  expect(sent()).toEqual([]);
  expect(field().value).toBe('/foo,bar.com');
});

it('filters the list by what is typed', async () => {
  const { unmount } = await open();
  expect(screen.getByText('noExpressionsText')).toBeTruthy();
  unmount();
  await open(rule('example.com'), rule('other.org'));
  expect(shown()).toEqual(['example.com', 'other.org']);
  await type('exam');
  expect(shown()).toEqual(['example.com']);
  await type('nothing');
  expect(screen.getByText('noSearchExpressionsFound')).toBeTruthy();
});

describe('the table', () => {
  const [white, grey] = [rule('example.com'), rule('grey.com', 'GREY')];
  const editor = () =>
    document.querySelector<HTMLInputElement>('.editableExpression input');
  const edit = async () => {
    await click(screen.getAllByTitle('editExpressionText')[0]);
    return editor() as HTMLInputElement;
  };

  it('saves an edit on Enter, without the spaces around it', async () => {
    const { sent } = await open(white, grey);
    const input = await edit();
    expect(input.value).toBe('example.com');
    expect(document.activeElement).toBe(input);
    // jsdom trims what is typed in a url input, Chrome and Firefox do not.
    input.type = 'text';
    fireEvent.input(input, { target: { value: ' 10.0.0.0/8 ' } });
    fireEvent.keyUp(input, { key: 'Enter' });
    expect(sent()).toEqual([updated({ ...white, expression: '10.0.0.0/8' })]);
    expect(editor()).toBeNull();
  });

  it('cancels an edit on Escape', async () => {
    const { sent } = await open(white, grey);
    const input = await edit();
    fireEvent.input(input, { target: { value: 'example.org' } });
    fireEvent.keyUp(input, { key: 'Escape' });
    expect(shown()).toEqual(['example.com', 'grey.com']);
    expect(sent()).toEqual([]);
  });

  it('says what is wrong with an edit instead of saving it', async () => {
    const { sent } = await open(white);
    const input = await edit();
    fireEvent.input(input, { target: { value: 'bad host' } });
    await click('saveExpressionText');
    expect(sent()).toEqual([]);
    expect(input.className).toContain('is-invalid');
    expect(texts('.invalid-feedback')).toEqual(['inputErrorSpace']);
    await click('stopEditingText');
    expect(editor()).toBeNull();
  });

  it('switches the list type and removes expressions', async () => {
    const { sent } = await open(white, grey);
    await click('toggleToGreyListWordText');
    await click(screen.getAllByTitle('removeExpressionText')[1]);
    expect(sent()).toEqual([
      updated({ ...white, listType: 'GREY' }),
      { id: 'grey.com', storeId: 'default', type: 'removeExpression' },
    ]);
    expect(shown()).toEqual(['example.com']);
  });

  it('only renders the rows again that change', async () => {
    await open(...['a.com', 'b.com', 'c.com'].map((text) => rule(text)));
    const getMessage = jest.mocked(browser.i18n.getMessage);
    const rendered = () =>
      getMessage.mock.calls.filter(([key]) => key === 'optionsText').length +
      getMessage.mock.calls.filter(([key]) => key === 'removeExpressionText')
        .length;
    getMessage.mockClear();
    const input = await edit();
    // One row and the head of the table.
    expect(rendered()).toBe(2);
    getMessage.mockClear();
    fireEvent.input(input, { target: { value: 'a.org' } });
    expect(rendered()).toBe(0);
    await click(screen.getAllByTitle('toggleToGreyListWordText')[2]);
    expect(rendered()).toBe(2);
  });
});

describe('the options of an expression', () => {
  const show = (expression: Expression, state = {}) =>
    renderPage(<ExpressionOptions rule={expression} />, {}, state);
  const box = (name: string) => screen.getByRole('checkbox', { name });
  const isTicked = (name: string) =>
    box(name).getAttribute('aria-checked') === 'true';

  it.each([
    [
      rule('a.com', 'GREY'),
      'linux',
      [
        'keepCacheGreyText',
        'keepIndexedDBGreyText',
        'keepLocalstorageGreyText',
        'keepServiceWorkersGreyText',
        'keepAllCookiesGreyText',
      ],
    ],
    // No site data.
    [rule('file:///home'), 'linux', ['keepAllCookiesText']],
    [rule('a.com'), 'android', ['keepAllCookiesText']],
  ])('are those that it supports (%#)', async (expression, os, options) => {
    await show(expression, { os });
    expect(texts('[role="checkbox"]')).toEqual(options);
  });

  it('untick what it cleans', async () => {
    const expression = rule('a.com', 'WHITE', { cleanSiteData: ['Cache'] });
    const { sent } = await show(expression);
    expect(isTicked('keepCacheText')).toBe(false);
    await click(box('keepCacheText'));
    await click(box('keepIndexedDBText'));
    expect(sent()).toEqual([
      updated({ ...expression, cleanSiteData: [] }),
      updated({ ...expression, cleanSiteData: ['Cache', 'IndexedDB'] }),
    ]);
  });

  it('list the cookies of its site by name, to keep only some', async () => {
    world.cookies = [
      cookie('b', 'a.com'),
      cookie('a', '.a.com'),
      cookie(MARKER_COOKIE, 'a.com'),
    ];
    const expression = rule('a.com', 'WHITE', { cookieNames: ['gone'] });
    const { rerender, sent } = await show(expression);
    await click(box('keepAllCookiesText'));
    expect(sent()).toEqual([
      updated({ ...expression, cleanAllCookies: false }),
    ]);
    const some = { ...expression, cleanAllCookies: false };
    rerender(<ExpressionOptions rule={some} />);
    await update();
    expect(texts('[role="checkbox"]').slice(5)).toEqual(['a', 'b', 'gone']);
    expect(isTicked('gone')).toBe(true);
    await click(box('b'));
    await click(box('gone'));
    expect(sent().slice(1)).toEqual([
      updated({ ...some, cookieNames: ['gone', 'b'] }),
      updated({ ...some, cookieNames: [] }),
    ]);
  });

  it.each([
    ['*.example.com', 'example.com', '.sub.example.com', 'other.com'],
    ['example.com', 'example.com', '.example.com', 'sub.example.com'],
    ['/^a\\.example\\.com$/', undefined, '.a.example.com', 'b.example.com'],
    ['git*b.com', undefined, 'github.com', 'example.com'],
    ['2001:0db8::1', undefined, '[2001:db8::1]', '[2001:db8::2]'],
    ['10.0.0.0/8', undefined, '10.1.2.3', '11.1.2.3'],
  ])(
    'find the cookies that a cleanup would ask %s about',
    async (expression, domain, match, other) => {
      fake().cookies.getAll.mockResolvedValue([
        cookie('match', match),
        cookie('other', other),
      ]);
      await show(rule(expression, 'WHITE', { cleanAllCookies: false }));
      expect(texts('[role="checkbox"]').at(-1)).toBe('match');
      // The browser can only look up a plain domain.
      const [[details]] = fake().cookies.getAll.mock.calls;
      expect(details.domain).toBe(domain);
      expect(details.storeId).toBe('firefox-default');
    },
  );

  it('find the cookies of a local directory, and of private windows', async () => {
    world.cookies = [cookie('local', '', { path: '/home/user/a.html' })];
    const some = { cleanAllCookies: false };
    await show(rule('file:///home/user', 'WHITE', some));
    expect(box('local')).toBeTruthy();
    world.isChrome = true;
    await show(rule('a.com', 'WHITE', { ...some, storeId: 'private' }));
    expect(fake().cookies.getAll).toHaveBeenLastCalledWith(
      expect.objectContaining({ storeId: '1' }),
    );
  });
});

describe('importing expressions', () => {
  it('adds what is valid in a file, and says what is not', async () => {
    const { sent } = await open();
    const lists = {
      default: [
        { expression: 'a.com', listType: 'WHITE' },
        { expression: 'bad host', listType: 'WHITE' },
        {
          cleanLocalStorage: true,
          expression: 'b.com, /x{1,2}/',
          listType: 'GREY',
        },
        null,
      ],
      'firefox-container-1': 'not a list',
    };
    await chooseFile('importURLSText', JSON.stringify(lists));
    expect(sent()).toEqual([
      added(draft('a.com'), draft('b.com', 'GREY'), draft('/x{1,2}/', 'GREY')),
    ]);
    expect(banner('success')).toBe('importValidExpressions:3|file.json');
    expect(banner('danger')?.split('\n')).toEqual([
      'importInvalidExpressions',
      '- bad host (default) -> inputErrorSpace',
      '- null (default)',
      '- importListNotArray:firefox-container-1',
    ]);
  });

  it('does not apply the defaults for new rules to exported ones', async () => {
    const { sent } = await open();
    // Version 4.2.2 does not save that a rule keeps all cookies.
    const exported = { ...rule('bank.com'), cleanSiteData: undefined };
    await chooseFile('importURLSText', JSON.stringify({ default: [exported] }));
    const expected = { cleanAllCookies: true, cleanSiteData: [] };
    expect(sent()).toEqual([
      added({ ...draft('bank.com'), ...expected, cookieNames: [] }),
    ]);
  });

  it.each([
    [['firefox-private', 'private'], ['private']],
    [['firefox-private'], ['firefox-private']],
  ])('of the lists %p for private windows adds %p', async (ids, expected) => {
    world.isChrome = true;
    const { sent } = await open();
    const lists = Object.fromEntries(
      ids.map((storeId) => [storeId, [rule('a.com', 'WHITE', { storeId })]]),
    );
    await chooseFile('importURLSText', JSON.stringify(lists));
    const [command] = sent();
    expect(
      command.type === 'addExpressions' &&
        command.expressions.map(({ storeId }) => storeId),
    ).toEqual(expected);
  });

  it('adds nothing when it cannot be read', async () => {
    const { sent } = await open();
    await chooseFile('importURLSText', '{');
    expect(banner('danger')).toMatch(/^SyntaxError/);
    expect(sent()).toEqual([]);
  });
});

it('exports the lists', async () => {
  const download = jest.spyOn(files, 'downloadJson').mockReturnValue('');
  await open(rule('a.com'));
  await click('exportTitleTimestamp');
  expect(download).toHaveBeenCalledWith(
    { default: [rule('a.com')] },
    'Expressions',
  );
});

describe('more than one list', () => {
  const inList = (text: string, storeId: string) =>
    rule(text, 'WHITE', { storeId });
  const lists = {
    default: [rule('example.com')],
    'firefox-container-1': [inList('work.com', 'firefox-container-1')],
    'firefox-container-9': [inList('gone.com', 'firefox-container-9')],
    'firefox-private': [inList('secret.com', 'firefox-private')],
  };
  const show = () =>
    renderPage(
      <Expressions />,
      { contextualIdentities: true },
      {
        containerNames: {
          default: 'Default',
          'firefox-container-1': 'Work',
          'firefox-container-2': 'Empty',
        },
        lists,
      },
    );

  it('has a tab for each list and each container', async () => {
    await show();
    expect(texts('.nav-link')).toEqual([
      'defaultText',
      'Work',
      'Empty',
      'missingContainerText',
      'privateListText',
    ]);
    const seen = [];
    for (const name of ['Work', 'missingContainerText', 'privateListText']) {
      await click(screen.getByText(name));
      seen.push([...texts('h5'), ...shown()]);
    }
    expect(seen).toEqual([
      ['currentContainerInfo:firefox-container-1|Work', 'work.com'],
      [
        'currentContainerInfo:firefox-container-9|missingContainerText',
        'gone.com',
      ],
      ['currentContainerInfo:firefox-private|privateListText', 'secret.com'],
    ]);
  });

  it('hides the lists of containers while support for them is off', async () => {
    await renderPage(<Expressions />, {}, { lists });
    expect(texts('.nav-link')).toEqual(['defaultText', 'privateListText']);
  });

  it('shows the list of private windows in Chrome too', async () => {
    world.isChrome = true;
    const list = [inList('secret.com', 'private')];
    await renderPage(<Expressions />, {}, { lists: { private: list } });
    await click(screen.getByText('privateListText'));
    expect(shown()).toEqual(['secret.com']);
  });

  it('removes a list once the number of its expressions is typed', async () => {
    const prompt = jest.spyOn(window, 'prompt').mockReturnValue('2');
    const { sent } = await show();
    await click(screen.getByText('Empty'));
    await click('removeListText');
    expect(banner('danger')).toBe('removeAllExpressionsNoneFound');
    await click(screen.getByText('privateListText'));
    await click('removeListText');
    expect(prompt).toHaveBeenLastCalledWith(
      'removeAllExpressionsConfirm:1|firefox-private',
    );
    expect(sent()).toEqual([]);
    prompt.mockReturnValue('1');
    await click('removeListText');
    expect(sent()).toEqual([
      { storeId: 'firefox-private', type: 'removeList' },
    ]);
    expect(banner('success')).toBe('removeListText: firefox-private');
    // Its tab is gone.
    expect(shown()).toEqual(['example.com']);
    prompt.mockReturnValue('3');
    await click('removeAllExpressions');
    expect(shown()).toEqual([]);
  });

  it('gets default options in each of them', async () => {
    const { sent } = await show();
    await click('createDefaultExpressionOptionsText');
    const [command] = sent();
    expect(command).toMatchObject({ type: 'addExpressions' });
    expect(
      command.type === 'addExpressions' && command.expressions,
    ).toHaveLength(10);
  });
});
