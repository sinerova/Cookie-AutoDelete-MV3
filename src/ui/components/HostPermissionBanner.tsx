// SPDX-License-Identifier: MIT
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { logFailure } from '../../services/log';

const ALL_URLS = { origins: ['<all_urls>'] };

/**
 * Firefox lets users take away the access to sites. Without it cookies can't be read
 * or deleted, so say so and offer to ask for it again, which needs a click.
 */
export const HostPermissionBanner = () => {
  const [isMissing, setIsMissing] = useState(false);
  const update = (answer: Promise<boolean>) =>
    logFailure(
      answer.then((isGranted) => setIsMissing(!isGranted)),
      'Could not check the access to sites',
    );
  useEffect(() => update(browser.permissions.contains(ALL_URLS)), []);
  if (!isMissing) return null;
  return (
    <div className="alert alert-warning m-2" role="alert">
      <div>{t('hostPermissionMissingText')}</div>
      <button
        className="btn btn-sm btn-warning mt-2"
        onClick={() => update(browser.permissions.request(ALL_URLS))}
        type="button"
      >
        {t('hostPermissionGrantText')}
      </button>
    </div>
  );
};
