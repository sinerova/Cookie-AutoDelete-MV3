import { createBrowser, createWorld } from './fakeBrowser';

const reset = () => {
  const world = createWorld();
  Object.assign(global, { browser: createBrowser(world), world });
};
// Also for what a spec sets up outside its tests.
reset();

/** The errors that were logged so far. */
const takeErrors = (): string[] => {
  const mock = jest.mocked(console.error);
  const errors = mock.mock.calls.map(([message]) => String(message));
  mock.mockClear();
  return errors;
};
Object.assign(global, { takeErrors });

beforeEach(() => {
  jest.useRealTimers();
  reset();
  for (const method of ['debug', 'error'] as const)
    jest.spyOn(console, method).mockImplementation(() => undefined);
});

afterEach(() => {
  // A test that expects an error takes it.
  expect(takeErrors()).toEqual([]);
});
