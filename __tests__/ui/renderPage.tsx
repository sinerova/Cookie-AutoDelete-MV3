import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { RemoteStore } from '../../src/bridge';
import type { Settings } from '../../src/settings';
import { createStore } from '../../src/store';
import type { Command, State } from '../../src/types';
import { StoreContext } from '../../src/ui/store';
import { settle, stateWith } from '../helpers';

/** Renders a component the way the popup and the settings page do. */
export const renderPage = async (
  ui: ReactElement,
  settings: Partial<Settings> = {},
  state: Partial<State> = {},
) => {
  const { dispatch, getState, subscribe } = createStore(
    stateWith(settings, state),
  );
  const send = jest.fn((command: Command) => {
    if (command.type !== 'cleanUp') dispatch(command);
  });
  const store: RemoteStore = { getState, send, subscribe };
  const wrap = (content: ReactElement) => (
    <StoreContext value={store}>{content}</StoreContext>
  );
  const result = render(wrap(ui));
  await update();
  return {
    ...result,
    getState,
    rerender: (next: ReactElement) => result.rerender(wrap(next)),
    /** The commands that the page has sent. */
    sent: () => send.mock.calls.map(([command]) => command),
  };
};

/** Lets what the page waits for arrive. */
export const update = () => act(settle);

export const byId = (id: string) => document.getElementById(id) as HTMLElement;
export const click = async (element: string | Element) => {
  fireEvent.click(
    typeof element === 'string' ? screen.getByTitle(element) : element,
  );
  await update();
};
export const texts = (selector: string) =>
  Array.from(document.querySelectorAll(selector), (el) => el.textContent);
export const banner = (kind: 'danger' | 'success') =>
  texts(`.alertPreWrap.alert-${kind}`)[0];

/** Chooses a file with the button that has this text. */
export const chooseFile = async (
  button: string,
  content: string,
  name = 'file.json',
  type = 'application/json',
) => {
  const input = screen.getByTitle(button).querySelector('input');
  const file = new File([content], name, { type });
  // jsdom cannot read files.
  file.text = async () => content;
  fireEvent.change(input as HTMLInputElement, { target: { files: [file] } });
  await update();
};
