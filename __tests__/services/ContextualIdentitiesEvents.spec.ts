/**
 * Copyright (c) 2020-2022 Kenneth Tran and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import { when } from 'jest-when';

import { ReduxConstants } from '../../src/typings/ReduxConstants';
import ContextualIdentitiesEvents from '../../src/services/ContextualIdentitiesEvents';
import * as Lib from '../../src/services/Libs';
import { ListType, SettingID } from '../../src/typings/Enums';
import { addCache, changeSetting, resetSettings, store } from './fixtures';

const spyLib: JestSpyObject = global.generateSpies(Lib);

const wildCardWhiteListGoogle: Expression = {
  expression: '*.google.com',
  id: '1',
  listType: ListType.GREY,
  storeId: 'remove-container-1',
};

const defaultContextualIdentity: browser.contextualIdentities.ContextualIdentity =
  {
    cookieStoreId: 'firefox-container-0',
    color: 'blue',
    colorCode: '#37adff',
    icon: 'fingerprint',
    iconUrl: 'resource://usercontext-content/fingerprint.svg',
    name: 'Testing Container',
  };

describe('ContextualIdentitiesEvents', () => {
  beforeAll(() => {
    when(global.browser.runtime.getManifest)
      .calledWith()
      .mockReturnValue({ version: '0.12.34' } as never);
    when(global.browser.contextualIdentities.query)
      .calledWith({})
      .mockResolvedValue([
        defaultContextualIdentity,
        { ...defaultContextualIdentity, cookieStoreId: 'firefox-container-1' },
        { ...defaultContextualIdentity, cookieStoreId: 'firefox-container-99' },
      ] as never);
  });
  beforeEach(() => {
    // The container listeners are registered at start-up and ignore events while this is off.
    changeSetting(SettingID.CONTEXTUAL_IDENTITIES, true);
  });
  afterEach(() => {
    resetSettings();
  });

  describe('init', () => {
    it('should do nothing if browser.contextualIdentities do not exist', () => {
      // Override setup of browser.contextualIdentities
      const jestContextualIdentities = global.browser.contextualIdentities;
      global.browser.contextualIdentities = undefined;
      ContextualIdentitiesEvents.init();
      expect(spyLib.getSetting).not.toHaveBeenCalled();
      // Restore browser.contextualIdentities for future tests
      global.browser.contextualIdentities = jestContextualIdentities;
    });
    it('should do nothing if contextualIdentities setting is false/disabled', async () => {
      changeSetting(SettingID.CONTEXTUAL_IDENTITIES, false);
      await ContextualIdentitiesEvents.init();
      expect(global.browser.contextualIdentities.query).not.toHaveBeenCalled();
    });
    it('should populate cache with existing container maps', async () => {
      changeSetting(SettingID.CONTEXTUAL_IDENTITIES, true);
      await ContextualIdentitiesEvents.init();
      expect(store.getState().cache['firefox-container-1']).toEqual(
        'Testing Container',
      );
      expect(store.getState().cache['firefox-default']).toEqual('Default');
    });
  });

  describe('deInit()', () => {
    it('should do nothing if browser.contextualIdentities do not exist', async () => {
      const jestContextualIdentities = global.browser.contextualIdentities;
      global.browser.contextualIdentities = undefined;
      await expect(
        ContextualIdentitiesEvents.deInit(),
      ).resolves.toBeUndefined();
      global.browser.contextualIdentities = jestContextualIdentities;
    });
    it('should remove all existing containers from cache', async () => {
      addCache('firefox-container-99', 'TestContainer');
      await ContextualIdentitiesEvents.deInit();
      expect(store.getState().cache['firefox-container-99']).toBeUndefined();
    });
  });

  describe('listeners', () => {
    it('should ignore container events while the containers setting is disabled', () => {
      changeSetting(SettingID.CONTEXTUAL_IDENTITIES, false);
      ContextualIdentitiesEvents.onContainerCreated({
        contextualIdentity: {
          ...defaultContextualIdentity,
          cookieStoreId: 'ignored-container',
        },
      });
      expect(store.getState().cache['ignored-container']).toBeUndefined();
    });
  });

  describe('onContainerCreated()', () => {
    it('should add the new container map into the cache', () => {
      ContextualIdentitiesEvents.onContainerCreated({
        contextualIdentity: {
          ...defaultContextualIdentity,
          cookieStoreId: 'new-container-1',
        },
      });
      expect(store.getState().cache['new-container-1']).toEqual(
        'Testing Container',
      );
    });
  });

  describe('onContainerRemoved()', () => {
    it('should set undefined that cookieStoreId from cache', () => {
      addCache('remove-container-1', 'AShortLivedContainer');
      ContextualIdentitiesEvents.onContainerRemoved({
        contextualIdentity: {
          ...defaultContextualIdentity,
          cookieStoreId: 'remove-container-1',
        },
      });
      expect(store.getState().cache['remove-container-1']).toBeUndefined();
    });
    it('should not remove expression list if related setting is disabled', () => {
      changeSetting(SettingID.CONTEXTUAL_IDENTITIES_AUTOREMOVE, false);
      store.dispatch({
        payload: wildCardWhiteListGoogle,
        type: ReduxConstants.ADD_EXPRESSION,
      });
      ContextualIdentitiesEvents.onContainerRemoved({
        contextualIdentity: {
          ...defaultContextualIdentity,
          cookieStoreId: 'remove-container-1',
        },
      });
      expect(store.getState().lists).toHaveProperty('remove-container-1');
    });
    it('should remove expression list if related setting is enabled', () => {
      changeSetting(SettingID.CONTEXTUAL_IDENTITIES_AUTOREMOVE, true);
      store.dispatch({
        payload: wildCardWhiteListGoogle,
        type: ReduxConstants.ADD_EXPRESSION,
      });
      ContextualIdentitiesEvents.onContainerRemoved({
        contextualIdentity: {
          ...defaultContextualIdentity,
          cookieStoreId: 'remove-container-1',
        },
      });
      expect(store.getState().lists).not.toHaveProperty('remove-container-1');
    });
  });

  describe('onContainerUpdated()', () => {
    it('should do nothing if for some reason the container updated was not in the cache', () => {
      ContextualIdentitiesEvents.onContainerUpdated({
        contextualIdentity: {
          ...defaultContextualIdentity,
          cookieStoreId: 'non-existent-0',
        },
      });
      expect(store.getState().cache['non-existent-0']).toBeUndefined();
    });

    it('should update the container name accordingly', () => {
      addCache('container-01', 'oldValue');
      ContextualIdentitiesEvents.onContainerUpdated({
        contextualIdentity: {
          ...defaultContextualIdentity,
          cookieStoreId: 'container-01',
          name: 'newValue',
        },
      });
      expect(store.getState().cache['container-01']).toEqual('newValue');
    });
  });
});
