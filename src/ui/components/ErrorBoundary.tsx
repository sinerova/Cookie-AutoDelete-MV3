// SPDX-License-Identifier: MIT
import { Component, type ReactNode } from 'react';
import { t } from '../../i18n';
import { logError } from '../../services/log';
import { downloadJson, downloadSettings } from '../files';
import { useAppState, useSend } from '../store';
import { IconButton } from './Buttons';

const ErrorPage = ({ error }: { error: Error }) => {
  const lists = useAppState((state) => state.lists);
  const settings = useAppState((state) => state.settings);
  const send = useSend();
  const reset = async () => {
    await browser.storage.local.clear();
    send({ type: 'resetAll' });
    browser.runtime.reload();
  };
  return (
    <div className="alert alert-danger alertPreWrap" role="alert">
      <h4 className="alert-heading">{t('errorText')}</h4>
      {String(error)}
      <details style={{ whiteSpace: 'pre-wrap' }}>{error.stack}</details>
      <hr />
      <p className="mb-0">
        <IconButton
          className="btn-primary"
          icon="download"
          onClick={() => downloadSettings(settings)}
          text={t('exportSettingsText')}
          title={t('exportTitleTimestamp')}
        />
        <IconButton
          className="btn-primary"
          icon="download"
          onClick={() => downloadJson(lists, 'Expressions')}
          text={t('exportURLSText')}
          title={t('exportTitleTimestamp')}
        />
        <IconButton
          className="btn-danger"
          icon="skull-crossbones"
          onClick={() => void reset()}
          text={t('resetExtensionDataText')}
        />
      </p>
    </div>
  );
};

/** Shows what went wrong instead of a blank page. Only a class can catch errors. */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { error?: Error }
> {
  public static getDerivedStateFromError(error: Error) {
    return { error };
  }

  public override state: { error?: Error } = {};

  public override componentDidCatch(error: Error) {
    logError('A page failed', error);
  }

  public override render() {
    const { error } = this.state;
    return error ? <ErrorPage error={error} /> : this.props.children;
  }
}
