/**
 * Copyright (c) 2019-2022 Kenneth Tran and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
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

import type { SiteDataType } from '../typings/Enums';

/**
 * Returns a new list of site data types with the type added or removed.
 * The list comes from the store, so it must never be changed in place.
 */
export const toggleSiteData = (
  current: readonly SiteDataType[] | undefined,
  key: SiteDataType,
  canClean: boolean,
): SiteDataType[] => {
  const list = current ?? [];
  if (!canClean) return list.filter((s) => s !== key);
  return list.includes(key) ? [...list] : [...list, key];
};

/**
 *  Dynamically generate timestamp as a string
 */
export const appendDynamicTimestamp = (): string => {
  // We take into account the timezone offset since using Date.toISOString() returns in UTC/GMT.
  return new Date(new Date().getTime() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, -5)
    .replace('T', '_')
    .replace(/:/g, '.');
};

/**
 * True for a JSON file to import. Windows often reports no type or text/plain,
 * so the .json extension is accepted then.
 */
export const isJsonFile = (file: File): boolean =>
  file.type === 'application/json' ||
  ((file.type === '' || file.type === 'text/plain') &&
    file.name.toLowerCase().endsWith('.json'));

/**
 * Downloads an object as a JSON file. Returns the name of the file.
 * https://stackoverflow.com/questions/19721439/download-json-object-as-a-file-from-browser
 */
export const downloadObjectAsJSON = (
  exportObj: Record<string, unknown>,
  exportName: string,
): string => {
  const json = JSON.stringify(exportObj, null, 2);
  const dataHref = URL.createObjectURL(
    new Blob([json], { type: 'application/json;charset=utf-8' }),
  );
  const downloadName = `CAD_${exportName}_${appendDynamicTimestamp()}.json`;
  const downloadNode = document.createElement('a');
  downloadNode.setAttribute('href', dataHref);
  downloadNode.setAttribute('download', downloadName);
  downloadNode.setAttribute('target', '_blank');
  document.body.appendChild(downloadNode);
  downloadNode.click();
  downloadNode.remove();
  setTimeout(() => URL.revokeObjectURL(dataHref), 1000);
  return downloadName;
};
