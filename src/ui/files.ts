// SPDX-License-Identifier: MIT
import { t } from '../i18n';
import { toStoredSettings, type Settings } from '../settings';

/** 2020-05-08_01.23.45, in local time. */
const timestamp = (): string => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local
    .toISOString()
    .slice(0, 19)
    .replace('T', '_')
    .replaceAll(':', '.');
};

/** Downloads data as a JSON file. Returns the name of the file. */
export const downloadJson = (data: unknown, name: string): string => {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `CAD_${name}_${timestamp()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return link.download;
};

export const downloadSettings = (settings: Settings): string =>
  downloadJson({ settings: toStoredSettings(settings) }, 'CoreSettings');

/** Reads a JSON file that the user chose. */
export const readJson = async (file: File): Promise<unknown> => {
  const { name, type } = file;
  // Windows often reports no type, or text/plain.
  const isJson =
    type === 'application/json' ||
    (/^(text\/plain)?$/.test(type) && /\.json$/i.test(name));
  if (!isJson)
    throw new Error(`${t('importFileTypeInvalid')}:  ${name} (${type})`);
  return JSON.parse(await file.text());
};
