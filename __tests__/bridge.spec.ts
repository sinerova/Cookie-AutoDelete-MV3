import { BRIDGE_PORT, connectStore, createBridge } from '../src/bridge';
import { createState } from '../src/state';
import { createStore, type Store } from '../src/store';
import { createEvent } from './fakeBrowser';
import { fake, settle } from './helpers';

/** Two linked ports: what one side posts, the other side receives. */
const createPorts = () => {
  const sides = [0, 1].map(() => ({
    onDisconnect: createEvent(),
    onMessage: createEvent(),
  }));
  const close = () => sides.forEach((side) => side.onDisconnect.emit());
  const [background, page] = sides.map((side, i) => ({
    ...side,
    name: BRIDGE_PORT,
    postMessage: jest.fn((message: unknown) =>
      sides[1 - i].onMessage.emit(JSON.parse(JSON.stringify(message))),
    ),
  }));
  return { background, close, page };
};
type Ports = ReturnType<typeof createPorts>;

let store: Store;
const run = jest.fn();
const accept = ({ background }: Ports, ready = Promise.resolve(store)) =>
  createBridge(ready, run)(background as never);
/** Connects a page to the background over the given ports, one after the other. */
const open = (...connections: Ports[]) => {
  for (const ports of connections)
    fake().runtime.connect.mockImplementationOnce(() => {
      accept(ports);
      return ports.page;
    });
  return connectStore();
};
const addDelay = (delayBeforeClean: number) =>
  store.dispatch({ settings: { delayBeforeClean }, type: 'updateSettings' });

beforeEach(() => {
  run.mockReset();
  store = createStore(createState('linux'));
});

it('gives the page the state, and then only what changes', async () => {
  const ports = createPorts();
  const page = await open(ports);
  const before = page.getState();
  expect(before).toEqual(store.getState());
  const listener = jest.fn();
  const stop = page.subscribe(listener);
  addDelay(99);
  const { settings } = store.getState();
  expect(ports.background.postMessage).toHaveBeenLastCalledWith({ settings });
  expect(page.getState()).toEqual(store.getState());
  expect(page.getState().lists).toBe(before.lists);
  stop();
  addDelay(98);
  expect(listener).toHaveBeenCalledTimes(1);
});

it('runs the commands of a page once the store is ready', async () => {
  const ports = createPorts();
  let start!: (ready: Store) => void;
  accept(
    ports,
    new Promise((resolve) => {
      start = resolve;
    }),
  );
  ports.page.postMessage({ type: 'resetAll' });
  await settle();
  expect(run).not.toHaveBeenCalled();
  start(store);
  await settle();
  expect(run.mock.calls).toEqual([[{ type: 'resetAll' }]]);
});

it('logs a command that fails', async () => {
  const page = await open(createPorts());
  run.mockRejectedValue(new Error('broken'));
  page.send({ type: 'resetAll' });
  await settle();
  expect(takeErrors()).toEqual([expect.stringContaining('broken')]);
});

it('sends nothing more once the port is closed', async () => {
  const closed = createPorts();
  await open(closed);
  closed.close();
  closed.background.postMessage.mockClear();
  addDelay(1);
  expect(closed.background.postMessage).not.toHaveBeenCalled();
  // It can also turn out while sending.
  const closing = createPorts();
  await open(closing);
  closing.background.postMessage.mockImplementation(() => {
    throw new Error('disconnected');
  });
  addDelay(2);
  addDelay(3);
  expect(closing.background.postMessage).toHaveBeenCalledTimes(2);
});

it('gives up on a port that is closed before the first message', async () => {
  const ports = createPorts();
  ports.background.postMessage.mockImplementation(() => {
    throw new Error('Attempt to postMessage on disconnected port');
  });
  accept(ports);
  await settle();
  addDelay(99);
  expect(ports.background.postMessage).toHaveBeenCalledTimes(1);
});

it('connects again after the background was suspended, and catches up', async () => {
  jest.useFakeTimers();
  const [first, second] = [createPorts(), createPorts()];
  const page = await open(first, second);
  first.close();
  addDelay(42);
  page.send({ type: 'resetCounters' });
  expect(run).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(249);
  expect(fake().runtime.connect).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(1);
  expect(run.mock.calls).toEqual([[{ type: 'resetCounters' }]]);
  expect(page.getState()).toEqual(store.getState());
});

it('keeps a command when the port closes under it', async () => {
  jest.useFakeTimers();
  const [first, second] = [createPorts(), createPorts()];
  const page = await open(first, second);
  first.page.postMessage.mockImplementation(() => {
    throw new Error('disconnected');
  });
  page.send({ type: 'resetCounters' });
  first.close();
  await jest.advanceTimersByTimeAsync(250);
  expect(run).toHaveBeenCalledTimes(1);
});

it('gives up when the extension was reloaded', async () => {
  jest.useFakeTimers();
  const ports = createPorts();
  await open(ports);
  fake().runtime.connect.mockImplementation(() => {
    throw new Error('Extension context invalidated.');
  });
  ports.close();
  await jest.advanceTimersByTimeAsync(60_000);
  expect(fake().runtime.connect).toHaveBeenCalledTimes(2);
});
