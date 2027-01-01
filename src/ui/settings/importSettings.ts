// SPDX-License-Identifier: MIT
import { t } from '../../i18n';
import { isRecord } from '../../savedState';
import { isSettingName, readSetting, type Settings } from '../../settings';
import { readJson } from '../files';

/** Settings of older versions, which their exported files still have. */
const OBSOLETE_SETTINGS = [
  'greyCleanLocalstorage',
  'localstorageCleanup',
  'pluginDataCleanup',
  'whiteCleanLocalstorage',
];

const isNamed = (
  setting: unknown,
): setting is { name: string; value: unknown } =>
  isRecord(setting) && typeof setting.name === 'string';

/** Reads an exported file. Throws if anything in it is wrong, so nothing is changed. */
export const importSettings = async (
  file: File,
): Promise<Partial<Settings>> => {
  const json = await readJson(file);
  if (!isRecord(json) || !Array.isArray(json.settings))
    throw new Error(
      `${t('importFileValidationFailed')}. ${t('importMissingKey')} 'settings': ${file.name}`,
    );
  const damaged = json.settings.filter((s) => !isNamed(s));
  if (damaged.length > 0) {
    const entries = damaged.map((s) => JSON.stringify(s)).join(', ');
    throw new Error(`${t('importFileValidationFailed')}:  ${entries}`);
  }
  const saved = json.settings
    .filter(isNamed)
    .filter(({ name }) => !OBSOLETE_SETTINGS.includes(name));
  const unknown = saved.filter(({ name }) => !isSettingName(name));
  if (unknown.length > 0) {
    const names = unknown.map(({ name }) => name).join(', ');
    throw new Error(`${t('importCoreSettingsFailed')}:  ${names}`);
  }
  const values = saved.map(({ name, value }) => ({
    name,
    raw: value,
    value: isSettingName(name) ? readSetting(name, value) : undefined,
  }));
  const invalid = values.filter(({ value }) => value === undefined);
  if (invalid.length > 0) {
    const names = invalid.map((s) => `${s.name} (${JSON.stringify(s.raw)})`);
    throw new Error(`${t('importFileValidationFailed')}:  ${names.join(', ')}`);
  }
  return Object.fromEntries(values.map(({ name, value }) => [name, value]));
};
