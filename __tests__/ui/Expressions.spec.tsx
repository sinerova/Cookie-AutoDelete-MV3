/**
 * @jest-environment jsdom
 *
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */
import { act, fireEvent, screen } from '@testing-library/react';
import { ListType, SettingID, SiteDataType } from '../../src/typings/Enums';
import { ReduxConstants } from '../../src/typings/ReduxConstants';
import ExpressionOptions from '../../src/ui/common_components/ExpressionOptions';
import ExpressionTable from '../../src/ui/common_components/ExpressionTable';
import Expressions from '../../src/ui/settings/components/Expressions';
import * as UILibs from '../../src/ui/UILibs';
import { ANDROID, CHROME, FIREFOX, renderWithStore } from './renderWithStore';

const prompt = jest.spyOn(window, 'prompt');
const download = jest.spyOn(UILibs, 'downloadObjectAsJSON').mockReturnValue({});

beforeEach(() => {
  // jsdom has no prompt; every test that reaches one sets the answer.
  prompt.mockReturnValue(null);
});

const exp = (expression: string, extra: Partial<Expression> = {}) =>
  ({
    cleanSiteData: [],
    cookieNames: [],
    expression,
    id: expression,
    listType: ListType.WHITE,
    storeId: 'default',
    ...extra,
  }) as Expression;
const work = {
  cookieStoreId: 'firefox-container-1',
  name: 'Work',
} as browser.contextualIdentities.ContextualIdentity;

const added = (...payload: Partial<Expression>[]) => ({
  payload,
  type: ReduxConstants.ADD_EXPRESSIONS,
});
const updated = (payload: Expression) => ({
  payload,
  type: ReduxConstants.UPDATE_EXPRESSION,
});

const formText = () => document.getElementById('formText') as HTMLInputElement;
const typeExpression = (value: string) =>
  fireEvent.input(formText(), { target: { value } });
/** The expressions the table shows, in order. */
const shown = () =>
  Array.from(
    document.querySelectorAll<HTMLTextAreaElement>('.expressionTable textarea'),
    (t) => t.value,
  );
const banner = (kind: 'danger' | 'success') =>
  document.querySelector(`.alertPreWrap.alert-${kind}`)?.textContent;
/** Waits for a banner that appears once FileReader is done. */
const findBanner = async (kind: 'danger' | 'success') =>
  (
    await screen.findByText(
      (_, el) => el?.matches(`.alertPreWrap.alert-${kind}`) ?? false,
    )
  ).textContent;

describe('adding expressions', () => {
  it.each([
    [
      'Enter',
      ListType.WHITE,
      () => fireEvent.keyUp(formText(), { key: 'Enter' }),
    ],
    [
      'Shift+Enter',
      ListType.GREY,
      () => fireEvent.keyUp(formText(), { key: 'Enter', shiftKey: true }),
    ],
    [
      'the White button',
      ListType.WHITE,
      () => fireEvent.click(screen.getByTitle('toWhiteListText')),
    ],
    [
      'the Grey button',
      ListType.GREY,
      () => fireEvent.click(screen.getByTitle('toGreyListText')),
    ],
  ])('%s adds a %s expression', (_, listType, submit) => {
    const { dispatch } = renderWithStore(<Expressions />);
    typeExpression('example.com');
    submit();
    expect(dispatch.mock.calls).toEqual([
      [added({ expression: 'example.com', listType, storeId: 'default' })],
    ]);
    expect(formText().value).toBe('');
    expect(shown()).toEqual(['example.com']);
    expect(banner('success')).toBe(
      `inputAddSuccess:1|${listType.toLowerCase()}ListWordText\n- example.com`,
    );
  });

  it.each([
    [
      'a comma-separated list',
      'a.com, b.com,c.com',
      ['a.com', 'b.com', 'c.com'],
    ],
    [
      'a regex with commas',
      '/a{1,3}\\.example\\.com/, b.com',
      ['/a{1,3}\\.example\\.com/', 'b.com'],
    ],
  ])('adds %s in one action', (_, input, expressions) => {
    const { dispatch } = renderWithStore(<Expressions />);
    typeExpression(input);
    fireEvent.keyUp(formText(), { key: 'Enter' });
    expect(dispatch.mock.calls).toEqual([
      [
        added(
          ...expressions.map((expression) => ({
            expression,
            listType: ListType.WHITE,
            storeId: 'default',
          })),
        ),
      ],
    ]);
  });

  it('keeps invalid entries in the input and explains them', () => {
    const { dispatch } = renderWithStore(<Expressions />);
    typeExpression('good.com, bad host, bad/');
    fireEvent.click(screen.getByTitle('toWhiteListText'));
    expect(dispatch.mock.calls).toEqual([
      [
        added({
          expression: 'good.com',
          listType: ListType.WHITE,
          storeId: 'default',
        }),
      ],
    ]);
    expect(formText().value).toBe('bad host, bad/');
    expect(banner('danger')).toBe(
      'invalidNewExpressions\n- bad host -> inputErrorSpace\n- bad/ -> inputErrorSlashEndMissingStart',
    );

    // Clicking a banner dismisses it.
    fireEvent.click(screen.getByText(/^invalidNewExpressions/));
    fireEvent.click(screen.getByText(/^inputAddSuccess/));
    expect(banner('danger')).toBeUndefined();
    expect(banner('success')).toBeUndefined();
  });
});

describe('search', () => {
  it('filters the list by the input text', () => {
    renderWithStore(<Expressions />, {
      state: { lists: { default: [exp('example.com'), exp('other.org')] } },
    });
    expect(shown()).toEqual(['example.com', 'other.org']);
    typeExpression('exam');
    expect(shown()).toEqual(['example.com']);
    typeExpression('nothing');
    expect(shown()).toEqual([]);
    expect(screen.getByText('noSearchExpressionsFound')).toBeTruthy();
  });

  it('says when the list is empty', () => {
    renderWithStore(<Expressions />);
    expect(screen.getByText('noExpressionsText')).toBeTruthy();
  });
});

describe('ExpressionTable', () => {
  const white = exp('example.com');
  const grey = exp('grey.com', { listType: ListType.GREY });
  const renderTable = () =>
    renderWithStore(
      <ExpressionTable
        expressions={[white, grey]}
        storeId="default"
        expressionColumnTitle="Domain"
        emptyElement={<span>empty</span>}
      />,
    );
  const editInput = () =>
    document.querySelector<HTMLInputElement>('.editableExpression input');
  const startEditing = () => {
    fireEvent.click(screen.getAllByTitle('editExpressionText')[0]);
    return editInput() as HTMLInputElement;
  };

  it('saves an edit on Enter', () => {
    const { dispatch } = renderTable();
    const input = startEditing();
    expect(input.value).toBe('example.com');
    expect(document.activeElement).toBe(input);

    fireEvent.input(input, { target: { value: 'example.org' } });
    fireEvent.keyUp(input, { key: 'Enter' });
    expect(dispatch).toHaveBeenCalledWith(
      updated({ ...white, expression: 'example.org' }),
    );
    expect(editInput()).toBeNull();
  });

  it('cancels an edit on Escape', () => {
    const { dispatch } = renderTable();
    const input = startEditing();
    fireEvent.input(input, { target: { value: 'example.org' } });
    fireEvent.keyUp(input, { key: 'Escape' });
    expect(editInput()).toBeNull();
    expect(shown()).toEqual(['example.com', 'grey.com']);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('flags an invalid edit instead of saving it', () => {
    const { dispatch } = renderTable();
    const input = startEditing();
    fireEvent.input(input, { target: { value: 'bad host' } });
    fireEvent.click(screen.getByTitle('saveExpressionText'));
    expect(dispatch).not.toHaveBeenCalled();
    expect(input.parentElement?.className).toContain('was-validated');
    expect(document.querySelector('.invalid-feedback')?.textContent).toBe(
      'inputErrorSpace',
    );

    fireEvent.click(screen.getByTitle('stopEditingText'));
    expect(editInput()).toBeNull();
  });

  it('switches the list type and removes expressions', () => {
    const { dispatch } = renderTable();
    fireEvent.click(screen.getByTitle('toggleToGreyListWordText'));
    fireEvent.click(screen.getByTitle('toggleToWhiteListWordText'));
    fireEvent.click(screen.getAllByTitle('removeExpressionText')[1]);
    expect(dispatch.mock.calls).toEqual([
      [updated({ ...white, listType: ListType.GREY })],
      [updated({ ...grey, listType: ListType.WHITE })],
      [{ payload: grey, type: ReduxConstants.REMOVE_EXPRESSION }],
    ]);
  });
});

describe('ExpressionOptions', () => {
  const boxes = () =>
    screen.getAllByRole('checkbox').map((box) => box.textContent);

  it.each([
    [
      'a Firefox expression',
      FIREFOX,
      exp('example.com'),
      [
        'keepCacheText',
        'keepIndexedDBText',
        'keepLocalstorageText',
        'keepPluginDataText',
        'keepServiceWorkersText',
        'keepAllCookiesText',
      ],
    ],
    [
      'a Chrome grey expression',
      CHROME,
      exp('example.com', { listType: ListType.GREY }),
      [
        'keepCacheGreyText',
        'keepIndexedDBGreyText',
        'keepLocalstorageGreyText',
        'keepServiceWorkersGreyText',
        'keepAllCookiesGreyText',
      ],
    ],
    [
      'a file: expression',
      FIREFOX,
      exp('file:///home'),
      ['keepAllCookiesText'],
    ],
    [
      'Firefox for Android',
      ANDROID,
      exp('example.com'),
      ['keepAllCookiesText'],
    ],
  ])('offers the options %s supports', (_, cache, expression, options) => {
    renderWithStore(<ExpressionOptions expression={expression} />, {
      state: { cache },
    });
    expect(boxes()).toEqual(options);
  });

  it('sends the site data an expression cleans', () => {
    const expression = exp('example.com', {
      cleanSiteData: [SiteDataType.CACHE],
    });
    const { dispatch } = renderWithStore(
      <ExpressionOptions expression={expression} />,
    );
    // The boxes read "keep ...", so a cleaned type is unticked.
    const keepCache = screen.getByRole('checkbox', { name: 'keepCacheText' });
    expect(keepCache.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(keepCache);
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'keepIndexedDBText' }),
    );
    expect(dispatch.mock.calls).toEqual([
      [updated({ ...expression, cleanSiteData: [] })],
      [
        updated({
          ...expression,
          cleanSiteData: [SiteDataType.CACHE, SiteDataType.INDEXEDDB],
        }),
      ],
    ]);
  });

  const cookie = (name: string, domain: string, path = '/') => ({
    domain,
    name,
    path,
  });

  it.each([
    [
      'a domain',
      '*.example.com',
      { domain: 'example.com' },
      [cookie('match', 'example.com')],
    ],
    [
      'a regex',
      '/^a\\.example\\.com$/',
      {},
      [cookie('match', 'a.example.com'), cookie('other', 'b.example.com')],
    ],
    [
      'a file: expression',
      'file:///home/user',
      {},
      [
        cookie('match', '', '/home/user/page.html'),
        cookie('other', 'example.com', '/home/user'),
      ],
    ],
    [
      'a CIDR range',
      '10.0.0.0/8',
      {},
      [
        cookie('match', '10.1.2.3'),
        cookie('other', '192.168.0.1'),
        cookie('host', 'example.com'),
      ],
    ],
  ])(
    'lists the cookies of %s once Keep All Cookies is off',
    async (_, expression, query, cookies) => {
      global.browser.cookies.getAll.mockResolvedValue(cookies);
      const { dispatch } = renderWithStore(<Expressions />, {
        state: { lists: { default: [exp(expression)] } },
      });
      fireEvent.click(
        screen.getByRole('checkbox', { name: 'keepAllCookiesText' }),
      );
      expect(dispatch).toHaveBeenCalledWith(
        updated({ ...exp(expression), cleanAllCookies: false }),
      );
      expect(global.browser.cookies.getAll).toHaveBeenCalledWith({
        firstPartyDomain: undefined,
        partitionKey: {},
        storeId: 'firefox-default',
        ...query,
      });

      expect(
        await screen.findByRole('checkbox', { name: 'match' }),
      ).toBeTruthy();
      expect(screen.queryByRole('checkbox', { name: 'other' })).toBeNull();
      expect(screen.queryByRole('checkbox', { name: 'host' })).toBeNull();
    },
  );

  it('sends the cookie names to keep', async () => {
    global.browser.cookies.getAll.mockResolvedValue([
      cookie('a', 'example.com'),
      cookie('b', 'example.com'),
    ]);
    const expression = exp('example.com', {
      cleanAllCookies: false,
      cookieNames: ['a'],
    });
    const { dispatch } = renderWithStore(
      <ExpressionOptions expression={expression} />,
      { state: { cache: CHROME } },
    );
    const b = await screen.findByRole('checkbox', { name: 'b' });
    expect(global.browser.cookies.getAll).toHaveBeenCalledWith({
      domain: 'example.com',
      partitionKey: {},
      storeId: '0',
    });
    const a = screen.getByRole('checkbox', { name: 'a' });
    expect(a.getAttribute('aria-checked')).toBe('true');
    expect(b.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(b);
    fireEvent.click(a);
    expect(dispatch.mock.calls).toEqual([
      [updated({ ...expression, cookieNames: ['a', 'b'] })],
      [updated({ ...expression, cookieNames: [] })],
    ]);
  });
});

describe('import and export', () => {
  const importFile = (
    content: string,
    name = 'lists.json',
    type = 'application/json',
  ) => {
    const input = screen
      .getByTitle('importURLSText')
      .querySelector('input') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File([content], name, { type })] },
    });
  };

  it('adds the valid expressions of a file in one action', async () => {
    const { dispatch } = renderWithStore(<Expressions />);
    importFile(
      JSON.stringify({
        default: [
          { expression: 'a.com', listType: ListType.WHITE },
          { expression: 'bad host', listType: ListType.WHITE },
          {
            cleanLocalStorage: true,
            expression: 'b.com, /x{1,2}/',
            listType: ListType.GREY,
          },
        ],
        'firefox-container-1': 'not a list',
      }),
    );
    expect(await findBanner('success')).toBe(
      'importValidExpressions:3|lists.json',
    );
    expect(banner('danger')).toBe(
      'importInvalidExpressions\n- bad host (default) -> inputErrorSpace\n- importListNotArray:firefox-container-1',
    );
    // cleanLocalStorage is gone: older versions had it.
    expect(dispatch.mock.calls).toEqual([
      [
        added(
          { expression: 'a.com', listType: ListType.WHITE, storeId: 'default' },
          { expression: 'b.com', listType: ListType.GREY, storeId: 'default' },
          {
            expression: '/x{1,2}/',
            listType: ListType.GREY,
            storeId: 'default',
          },
        ),
      ],
    ]);
  });

  it.each([
    [
      'is not valid JSON',
      '{',
      'lists.json',
      'application/json',
      /^lists\.json - SyntaxError: /,
    ],
    [
      'is not a JSON file',
      'x',
      'notes.txt',
      'text/plain',
      /^Error: importFileTypeInvalid: {2}notes\.txt \(text\/plain\)$/,
    ],
  ])('adds nothing when the file %s', async (_, content, name, type, error) => {
    const { dispatch } = renderWithStore(<Expressions />);
    importFile(content, name, type);
    expect(await findBanner('danger')).toMatch(error);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('exports the lists', () => {
    const lists = { default: [exp('example.com')] };
    renderWithStore(<Expressions />, { state: { lists } });
    fireEvent.click(screen.getByTitle('exportTitleTimestamp'));
    expect(download).toHaveBeenCalledWith(lists, 'Expressions');
  });
});

describe('containers', () => {
  const renderContainers = async (lists: StoreIdToExpressionList) => {
    global.browser.contextualIdentities.query.mockResolvedValue([work]);
    const result = renderWithStore(<Expressions />, {
      settings: { [SettingID.CONTEXTUAL_IDENTITIES]: true },
      state: { lists },
    });
    await screen.findByText('Work');
    expect(global.browser.contextualIdentities.query).toHaveBeenCalledWith({});
    return result;
  };
  const header = () => document.querySelector('h5')?.textContent;
  const activeTab = () => document.querySelector('.nav-link.active');

  it('shows a tab per container and the list of the selected one', async () => {
    await renderContainers({
      default: [exp('example.com')],
      'firefox-container-1': [
        exp('work.com', { storeId: 'firefox-container-1' }),
      ],
      'firefox-container-9': [
        exp('gone.com', { storeId: 'firefox-container-9' }),
      ],
    });
    expect(
      Array.from(document.querySelectorAll('.nav-link'), (a) => a.textContent),
    ).toEqual(['defaultText', 'Work', 'missingContainerText']);
    expect(header()).toBe(
      'currentContainerInfo:defaultText|defaultContainerText',
    );
    expect(shown()).toEqual(['example.com']);

    fireEvent.click(screen.getByText('Work'));
    expect(activeTab()?.textContent).toBe('Work');
    expect(header()).toBe('currentContainerInfo:firefox-container-1|Work');
    expect(shown()).toEqual(['work.com']);

    fireEvent.click(screen.getByText('missingContainerText'));
    expect(activeTab()?.className).toContain('text-danger');
    expect(header()).toBe(
      'currentContainerInfo:firefox-container-9|missingContainerText',
    );
    expect(shown()).toEqual(['gone.com']);
  });

  it('removes the selected list once its size is typed into the prompt', async () => {
    const { dispatch } = await renderContainers({
      'firefox-container-1': [
        exp('work.com', { storeId: 'firefox-container-1' }),
      ],
    });
    fireEvent.click(screen.getByTitle('removeListText'));
    expect(prompt).not.toHaveBeenCalled();
    expect(banner('danger')).toBe('removeAllExpressionsNoneFound');

    fireEvent.click(screen.getByText('Work'));
    prompt.mockReturnValue('2');
    fireEvent.click(screen.getByTitle('removeListText'));
    expect(prompt).toHaveBeenCalledWith(
      'removeAllExpressionsConfirm:1|firefox-container-1',
    );
    expect(dispatch).not.toHaveBeenCalled();

    prompt.mockReturnValue('1');
    fireEvent.click(screen.getByTitle('removeListText'));
    expect(dispatch).toHaveBeenCalledWith({
      payload: 'firefox-container-1',
      type: ReduxConstants.REMOVE_LIST,
    });
    expect(banner('success')).toBe('removeListText: firefox-container-1');
  });
});

describe('removing all expressions', () => {
  it('needs the expression count typed into the prompt', () => {
    const { dispatch } = renderWithStore(<Expressions />, {
      state: {
        lists: {
          default: [exp('a.com')],
          'firefox-container-1': [
            exp('b.com', { storeId: 'firefox-container-1' }),
          ],
        },
      },
    });
    prompt.mockReturnValue('1');
    fireEvent.click(screen.getByTitle('removeAllExpressions'));
    expect(prompt).toHaveBeenCalledWith('removeAllExpressionsConfirm:2|2');
    expect(dispatch).not.toHaveBeenCalled();

    prompt.mockReturnValue('2');
    fireEvent.click(screen.getByTitle('removeAllExpressions'));
    expect(dispatch).toHaveBeenCalledWith({
      payload: {},
      type: ReduxConstants.CLEAR_EXPRESSIONS,
    });
    expect(shown()).toEqual([]);
    expect(banner('success')).toBe('removeAllExpressions');
  });

  it('says when there is nothing to remove', () => {
    renderWithStore(<Expressions />);
    fireEvent.click(screen.getByTitle('removeAllExpressions'));
    expect(prompt).not.toHaveBeenCalled();
    expect(banner('danger')).toBe('removeAllExpressionsNoneFound');
  });
});

describe('default expression options', () => {
  const defaults = (storeId: string) => [
    { expression: '_Default:GREY', listType: ListType.GREY, storeId },
    { expression: '_Default:WHITE', listType: ListType.WHITE, storeId },
  ];

  it.each([
    ['Chrome', CHROME, false, ['0']],
    ['Firefox', FIREFOX, false, ['firefox-default']],
    [
      'Firefox with containers',
      FIREFOX,
      true,
      ['firefox-container-1', 'firefox-default'],
    ],
  ])('%s creates them for every list', async (_, cache, containers, ids) => {
    global.browser.contextualIdentities.query.mockResolvedValue([work]);
    const { dispatch } = renderWithStore(<Expressions />, {
      settings: { [SettingID.CONTEXTUAL_IDENTITIES]: containers },
      state: { cache },
    });
    // Let the container query settle.
    await act(async () => undefined);
    fireEvent.click(screen.getByTitle('createDefaultExpressionOptionsText'));
    expect(dispatch).toHaveBeenCalledWith(added(...ids.flatMap(defaults)));
  });
});
