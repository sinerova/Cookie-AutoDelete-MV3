/**
 * @jest-environment jsdom
 *
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import Checkbox from '../../src/ui/common_components/Checkbox';
import CheckboxSetting from '../../src/ui/common_components/CheckboxSetting';
import ErrorBoundary from '../../src/ui/common_components/ErrorBoundary';
import HostPermissionBanner from '../../src/ui/common_components/HostPermissionBanner';
import IconButton from '../../src/ui/common_components/IconButton';
import SelectInput from '../../src/ui/common_components/SelectInput';
import { animateFlash } from '../../src/ui/popup/popupLib';
import * as UILibs from '../../src/ui/UILibs';
import { ListType, SettingID } from '../../src/typings/Enums';
import { ReduxConstants } from '../../src/typings/ReduxConstants';
import { renderWithStore, waitForCall } from './renderWithStore';

describe('Checkbox', () => {
  it('is labelled by its text and toggles on click, Space and Enter', () => {
    const onToggle = jest.fn();
    render(
      <Checkbox id="box" checked={false} onToggle={onToggle} text="Keep" />,
    );
    const box = screen.getByRole('checkbox', { name: 'Keep' });
    expect(box.getAttribute('aria-checked')).toBe('false');
    expect(box.getAttribute('aria-labelledby')).toBe('box-label');

    fireEvent.click(box);
    // fireEvent returns false when the handler called preventDefault().
    expect(fireEvent.keyDown(box, { key: ' ' })).toBe(false);
    expect(fireEvent.keyDown(box, { key: 'Enter' })).toBe(false);
    expect(fireEvent.keyDown(box, { key: 'a' })).toBe(true);
    expect(onToggle).toHaveBeenCalledTimes(3);
  });
});

describe('CheckboxSetting', () => {
  it('sends the flipped setting value', () => {
    const updateSetting = jest.fn();
    render(
      <CheckboxSetting
        settingObject={{ name: SettingID.ACTIVE_MODE, value: true }}
        text="Active"
        updateSetting={updateSetting}
      />,
    );
    const box = screen.getByRole('checkbox', { name: 'Active' });
    expect(box.getAttribute('aria-checked')).toBe('true');

    fireEvent.click(box);
    expect(updateSetting).toHaveBeenCalledWith({
      name: SettingID.ACTIVE_MODE,
      value: false,
    });
  });
});

describe('SelectInput', () => {
  const renderSelect = (
    props: Partial<React.ComponentProps<typeof SelectInput>>,
  ) => {
    const updateSetting = jest.fn();
    render(
      <SelectInput
        settingObject={{ name: 'select', value: 2 }}
        text="Pick"
        updateSetting={updateSetting}
        {...props}
      />,
    );
    const select = screen.getByLabelText('Pick') as HTMLSelectElement;
    return { select, updateSetting };
  };

  it('offers numSize + 1 numbers from numStart and sends a Number', () => {
    const { select, updateSetting } = renderSelect({ numSize: 3, numStart: 1 });
    expect(Array.from(select.options, (o) => o.value)).toEqual([
      '1',
      '2',
      '3',
      '4',
    ]);
    expect(select.value).toBe('2');

    fireEvent.change(select, { target: { value: '4' } });
    expect(updateSetting).toHaveBeenCalledWith({ name: 'select', value: 4 });
  });

  it('sends a string from inputOptions', () => {
    const { select, updateSetting } = renderSelect({
      inputOptions: ['auto', 'dark', 'light'],
      settingObject: { name: 'select', value: 'auto' },
    });
    fireEvent.change(select, { target: { value: 'dark' } });
    expect(updateSetting).toHaveBeenCalledWith({
      name: 'select',
      value: 'dark',
    });
  });

  it('keeps the current value when the selection is not an option', () => {
    const { select, updateSetting } = renderSelect({ numSize: 3, numStart: 1 });
    fireEvent.change(select, { target: { value: 'bogus' } });
    expect(updateSetting).toHaveBeenCalledWith({ name: 'select', value: 2 });
  });
});

describe('IconButton', () => {
  it.each([
    [undefined, 'BUTTON'],
    ['a', 'A'],
    ['input', 'LABEL'],
  ])('renders tag=%s as a %s that handles clicks', (tag, tagName) => {
    const onClick = jest.fn();
    render(
      <IconButton
        tag={tag}
        className="btn-primary"
        iconName="gear"
        title="Settings"
        text="Open"
        onClick={onClick}
      />,
    );
    const el = screen.getByTitle('Settings');
    expect(el.tagName).toBe(tagName);
    expect(el.className).toBe('btn btn-primary');
    expect(el.textContent).toBe('Open');

    fireEvent.click(el);
    expect(onClick).toHaveBeenCalled();
  });

  it('gives tag="input" a hidden file input that gets the input props', () => {
    const onChange = jest.fn();
    render(
      <IconButton
        tag="input"
        type="file"
        accept="application/json"
        className="btn-primary"
        iconName="download"
        title="Import"
        onChange={onChange}
      />,
    );
    const label = screen.getByTitle('Import');
    const input = label.querySelector('input') as HTMLInputElement;
    expect(input.type).toBe('file');
    expect(input.accept).toBe('application/json');
    expect(input.style.display).toBe('none');
    expect(label.hasAttribute('accept')).toBe(false);

    const file = new File(['{}'], 'export.json');
    fireEvent.change(input, { target: { files: [file] } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('ErrorBoundary', () => {
  const error = new Error('boom');
  const Boom = () => {
    throw error;
  };
  const lists = {
    default: [
      {
        expression: 'example.com',
        listType: ListType.WHITE,
        storeId: 'default',
      },
    ],
  };
  const download = jest
    .spyOn(UILibs, 'downloadObjectAsJSON')
    .mockReturnValue({});

  const renderBoom = () => {
    const result = renderWithStore(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
      { state: { lists } },
    );
    // React and cadLog both report the caught error.
    expect(global.console.error).toHaveBeenCalled();
    global.console.error.mockClear();
    return result;
  };

  it('shows the caught error with its stack', () => {
    renderBoom();
    expect(screen.getByText('errorText')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Error: boom');
    expect(document.querySelector('details')?.textContent).toBe(error.stack);
  });

  it('exports the settings and the expressions', () => {
    const { store } = renderBoom();
    fireEvent.click(screen.getByText('exportSettingsText'));
    expect(download).toHaveBeenCalledWith(
      { settings: Object.values(store.getState().settings) },
      'CoreSettings',
    );
    fireEvent.click(screen.getByText('exportURLSText'));
    expect(download).toHaveBeenCalledWith(lists, 'Expressions');
  });

  it('clears storage, resets the store, then reloads', async () => {
    const { clear } = global.browser.storage.local;
    const { reload } = global.browser.runtime;
    clear.mockResolvedValue(undefined);
    const { dispatch } = renderBoom();

    fireEvent.click(screen.getByTitle('resetExtensionDataText'));
    await waitForCall(() => expect(reload).toHaveBeenCalled());
    expect(dispatch).toHaveBeenCalledWith({ type: ReduxConstants.RESET_ALL });
    const order = [clear, dispatch, reload].map(
      (fn) => fn.mock.invocationCallOrder[0],
    );
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});

describe('HostPermissionBanner', () => {
  it('stays hidden while site access is granted', async () => {
    const { container } = render(<HostPermissionBanner />);
    await act(async () => undefined);
    expect(global.browser.permissions.contains).toHaveBeenCalledWith({
      origins: ['<all_urls>'],
    });
    expect(container.innerHTML).toBe('');
  });

  it('asks for missing site access and hides once it is granted', async () => {
    global.browser.permissions.contains.mockResolvedValue(false);
    global.browser.permissions.request.mockResolvedValue(true);
    render(<HostPermissionBanner />);
    expect(await screen.findByText('hostPermissionMissingText')).toBeTruthy();

    fireEvent.click(screen.getByText('hostPermissionGrantText'));
    expect(global.browser.permissions.request).toHaveBeenCalledWith({
      origins: ['<all_urls>'],
    });
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});

describe('animateFlash', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('adds the success or failure class for 1500 ms', () => {
    jest.useFakeTimers();
    const node = document.createElement('div');
    animateFlash(node, true);
    animateFlash(node, false);
    expect(node.className).toBe('successAnimated failureAnimated');

    jest.advanceTimersByTime(1499);
    expect(node.classList).toHaveLength(2);
    jest.advanceTimersByTime(1);
    expect(node.className).toBe('');
    expect(() => animateFlash(null, true)).not.toThrow();
  });
});
