/**
 * @jest-environment jsdom
 *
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

import { advanceTo, clear } from '../dateMock';
import {
  appendDynamicTimestamp,
  downloadObjectAsJSON,
  isJsonFile,
  toggleSiteData,
} from '../../src/ui/UILibs';
import { SiteDataType } from '../../src/typings/Enums';

describe('appendDynamicTimestamp', () => {
  afterEach(() => {
    clear();
  });
  it('should return dynamically generated timestamp.', () => {
    expect.assertions(2);
    advanceTo(new Date('2020-05-01 12:34:56'));
    expect(appendDynamicTimestamp()).toEqual('2020-05-01_12.34.56');
    advanceTo(new Date('2345-12-31 23:59:59'));
    expect(appendDynamicTimestamp()).toEqual('2345-12-31_23.59.59');
  });
});

describe('isJsonFile', () => {
  const file = (name: string, type: string) => new File(['{}'], name, { type });
  it('should accept a file with the JSON type', () => {
    expect(isJsonFile(file('export', 'application/json'))).toBe(true);
  });
  it('should accept a .json file without a type or as plain text (Windows)', () => {
    expect(isJsonFile(file('export.json', ''))).toBe(true);
    expect(isJsonFile(file('EXPORT.JSON', 'text/plain'))).toBe(true);
  });
  it('should reject other files', () => {
    expect(isJsonFile(file('export.txt', 'text/plain'))).toBe(false);
    expect(isJsonFile(file('export.json', 'image/png'))).toBe(false);
  });
});

describe('downloadObjectAsJSON', () => {
  // jsdom has neither of these.
  const createObjectURL = jest.fn<string, [Blob]>(() => 'blob:mock-url');
  const revokeObjectURL = jest.fn();
  beforeEach(() => {
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    jest.useFakeTimers({ now: new Date('2020-05-08 01:23:45') });
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  it('should download the object under a dated name, then free its URL', async () => {
    const click = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.href).toBe('blob:mock-url');
        expect(this.download).toBe('CAD_Test_2020-05-08_01.23.45.json');
      });
    expect(downloadObjectAsJSON({ foo: 'bar' }, 'Test')).toBe(
      'CAD_Test_2020-05-08_01.23.45.json',
    );
    expect(click).toHaveBeenCalledTimes(1);
    expect(createObjectURL.mock.calls[0][0].type).toBe(
      'application/json;charset=utf-8',
    );
    expect(revokeObjectURL).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
  });
});

describe('toggleSiteData', () => {
  it('should add a type without changing the list it was given', () => {
    const current = [SiteDataType.CACHE];
    const result = toggleSiteData(current, SiteDataType.INDEXEDDB, true);
    expect(result).toEqual([SiteDataType.CACHE, SiteDataType.INDEXEDDB]);
    expect(current).toEqual([SiteDataType.CACHE]);
  });
  it('should remove a type without changing the list it was given', () => {
    const current = [SiteDataType.CACHE, SiteDataType.INDEXEDDB];
    const result = toggleSiteData(current, SiteDataType.CACHE, false);
    expect(result).toEqual([SiteDataType.INDEXEDDB]);
    expect(current).toEqual([SiteDataType.CACHE, SiteDataType.INDEXEDDB]);
  });
  it('should not add a type twice', () => {
    expect(
      toggleSiteData([SiteDataType.CACHE], SiteDataType.CACHE, true),
    ).toEqual([SiteDataType.CACHE]);
  });
  it('should handle an expression without a list yet', () => {
    expect(toggleSiteData(undefined, SiteDataType.CACHE, true)).toEqual([
      SiteDataType.CACHE,
    ]);
    expect(toggleSiteData(undefined, SiteDataType.CACHE, false)).toEqual([]);
  });
});
