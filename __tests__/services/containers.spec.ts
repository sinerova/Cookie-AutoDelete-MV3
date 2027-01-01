import {
  onContainerChanged,
  onContainerRemoved,
  updateContainers,
} from '../../src/services/containers';
import { fake, getState, rule, startStore } from '../helpers';

const work = { cookieStoreId: 'firefox-container-1', name: 'Work' };
const change = {
  contextualIdentity: work as browser.contextualIdentities.ContextualIdentity,
};
const names = () => getState().containerNames;
const lists = { 'firefox-container-1': [rule('a.com')] };

beforeEach(() => {
  world.containers = [work];
});

it('knows the names of the containers only while support for them is on', async () => {
  startStore({ contextualIdentities: true });
  await updateContainers();
  expect(names()).toEqual({
    default: 'Default',
    'firefox-container-1': 'Work',
    'firefox-default': 'Default',
    'firefox-private': 'Private',
  });
  startStore({}, { containerNames: names() });
  await updateContainers();
  expect(names()).toEqual({});
});

it('follows a new or renamed container, and no other change', async () => {
  startStore({ contextualIdentities: true });
  await onContainerChanged(change);
  expect(names()).toMatchObject({ 'firefox-container-1': 'Work' });
  await onContainerChanged(change);
  expect(fake().contextualIdentities.query).toHaveBeenCalledTimes(1);
});

it.each([
  ['and its list', { contextualIdentities: true }, {}],
  [
    'but not its list, if that is off',
    { contextualIdentities: true, contextualIdentitiesAutoRemove: false },
    lists,
  ],
  ['or nothing while containers are off', {}, lists],
])('forgets a removed container %s', async (_, settings, left) => {
  world.containers = [];
  startStore(settings, { lists });
  await onContainerRemoved(change);
  expect(names()).not.toHaveProperty('firefox-container-1');
  expect(getState().lists).toEqual(left);
});
