// SPDX-License-Identifier: MIT
import { useDeferredValue, useMemo, useState } from 'react';
import { t } from '../../i18n';
import { toOwnListId } from '../../services/lists';
import { searchExpressions } from '../../services/matcher';
import type { ExpressionDraft, ListType, State } from '../../types';
import { FileButton, IconButton, LARGE } from '../components/Buttons';
import { ExpressionTable } from '../components/ExpressionTable';
import { parseExpressions } from '../expressionInput';
import { downloadJson } from '../files';
import { useAppState, useSend } from '../store';
import { Help, WIKI } from './Help';
import { importExpressions } from './importExpressions';
import { useResult } from './useResult';

const LIST_WORDS = {
  GREY: 'greyListWordText',
  WHITE: 'whiteListWordText',
} as const;

/**
 * Every list there is, and one for each container. While support for containers is
 * off, they use the default list, and lists of their own are out of use. So is a
 * list for the private windows of another browser.
 */
const getListIds = ({
  containerNames,
  lists,
  settings,
}: Pick<State, 'containerNames' | 'lists' | 'settings'>): string[] => {
  const isContainer = (id: string) => id.startsWith('firefox-container');
  const containers = Object.keys(containerNames).filter(isContainer);
  const used = Object.keys(lists).filter(
    (id) =>
      toOwnListId(id) === id &&
      (settings.contextualIdentities || !isContainer(id)),
  );
  return [...new Set(['default', ...containers, ...used])];
};

const ListTabs = ({
  current,
  ids,
  onOpen,
}: {
  current: string;
  ids: string[];
  onOpen: (id: string) => void;
}) => {
  const containerNames = useAppState((state) => state.containerNames);
  /** Undefined for a list whose container is gone. */
  const getName = (id: string): string | undefined => {
    if (id === 'default') return t('defaultText');
    if (id === 'private' || id === 'firefox-private')
      return t('privateListText');
    return containerNames[id];
  };
  const isDefault = current === 'default';
  const missing = t('missingContainerText');
  return (
    <>
      <h5>
        {t(
          'currentContainerInfo',
          isDefault ? t('defaultText') : current,
          isDefault ? t('defaultContainerText') : (getName(current) ?? missing),
        )}
      </h5>
      <ul className="row nav nav-tabs flex-column flex-sm-row">
        {ids.map((id) => {
          const name = getName(id);
          return (
            <li className="nav-item" key={id}>
              <a
                className={`nav-link ${id === current ? 'active' : ''} ${name ? '' : 'text-danger'}`}
                href="#tabExpressionList"
                onClick={() => onOpen(id)}
              >
                {name ?? missing}
              </a>
            </li>
          );
        })}
      </ul>
    </>
  );
};

export const Expressions = () => {
  const lists = useAppState((state) => state.lists);
  const containerNames = useAppState((state) => state.containerNames);
  const settings = useAppState((state) => state.settings);
  const send = useSend();
  const [input, setInput] = useState('');
  const [chosenList, setChosenList] = useState('default');
  const [banners, setResult] = useResult();

  const listIds = getListIds({ containerNames, lists, settings });
  const storeId = listIds.includes(chosenList) ? chosenList : 'default';
  const list = lists[storeId];
  // Typing stays fast in a list with thousands of expressions.
  const query = useDeferredValue(input);
  const rules = useMemo(
    () => searchExpressions(list ?? [], query),
    [list, query],
  );

  const addAll = (expressions: ExpressionDraft[]) => {
    if (expressions.length > 0) send({ expressions, type: 'addExpressions' });
  };
  const addInput = (listType: ListType) => {
    const { invalid, valid } = parseExpressions(input);
    addAll(valid.map((expression) => ({ expression, listType, storeId })));
    // What is wrong stays, to correct it.
    setInput(invalid.map(({ text }) => text).join(', '));
    const added = valid.map((text) => `- ${text}`).join(', ');
    const rejected = invalid.map((i) => `- ${i.text} -> ${i.reason}`);
    const count = String(valid.length);
    setResult({
      error:
        invalid.length > 0
          ? `${t('invalidNewExpressions')}\n${rejected.join('\n')}`
          : '',
      success:
        valid.length > 0
          ? `${t('inputAddSuccess', count, t(LIST_WORDS[listType]))}\n${added}`
          : '',
    });
  };
  const importFile = (file: File) =>
    void importExpressions(file)
      .then(({ errors, expressions }) => {
        addAll(expressions);
        const count = String(expressions.length);
        setResult({
          error:
            errors.length > 0
              ? `${t('importInvalidExpressions')}\n${errors.join('\n')}`
              : '',
          success:
            expressions.length > 0
              ? t('importValidExpressions', count, file.name)
              : '',
        });
      })
      .catch((e: unknown) => setResult({ error: String(e) }));
  /** Removes expressions once the user has typed how many there are. */
  const removeAfterPrompt = (
    count: number,
    what: string,
    remove: () => void,
  ) => {
    if (count === 0) {
      setResult({ error: t('removeAllExpressionsNoneFound') });
      return;
    }
    const question = t('removeAllExpressionsConfirm', String(count), what);
    if (window.prompt(question) === String(count)) remove();
  };

  return (
    <div className="col">
      <h1>{t('expressionListText')}</h1>
      <div className="row">
        <input
          autoFocus
          className="form-control d-inline w-100"
          id="formText"
          onChange={(e) => setInput(e.target.value)}
          onKeyUp={({ key, shiftKey }) => {
            if (key === 'Enter') addInput(shiftKey ? 'GREY' : 'WHITE');
          }}
          placeholder={t('domainPlaceholderText')}
          type="url"
          value={input}
        />
      </div>
      <div className="row">
        <div>
          <a
            href={`${WIKI}/Documentation#enter-expression`}
            rel="help noreferrer noopener"
            target="_blank"
          >
            {t('questionExpression')}
          </a>
          <Help anchor="enter-expression" />
        </div>
      </div>
      <div
        className="row justify-content-between"
        style={{ columnGap: '0.5em', paddingBottom: '8px', paddingTop: '8px' }}
      >
        <div className="col-sm col-md-auto">
          <div className="row px-0 justify-content-sm-center justify-content-md-start">
            <IconButton
              className="btn-primary"
              icon="download"
              onClick={() => downloadJson(lists, 'Expressions')}
              style={LARGE}
              text={t('exportURLSText')}
              title={t('exportTitleTimestamp')}
            />
            <FileButton
              className="btn-info"
              icon="upload"
              onFile={importFile}
              style={LARGE}
              text={t('importURLSText')}
            />
          </div>
          <div className="w-100" />
          <div
            className="row px-0 justify-content-sm-center justify-content-md-start"
            style={{ marginBottom: '5px', marginTop: '5px' }}
          >
            <IconButton
              className="btn-danger"
              icon="trash"
              onClick={() => {
                const all = Object.values(lists);
                const what = String(all.length);
                removeAfterPrompt(all.flat().length, what, () => {
                  send({ type: 'clearExpressions' });
                  setResult({ success: t('removeAllExpressions') });
                });
              }}
              style={LARGE}
              text={t('removeAllExpressions')}
            />
            <IconButton
              className="btn-dark"
              icon="rectangle-list"
              onClick={() =>
                addAll(
                  listIds.flatMap((id) =>
                    (['GREY', 'WHITE'] as const).map((listType) => ({
                      expression: `_Default:${listType}`,
                      listType,
                      storeId: id,
                    })),
                  ),
                )
              }
              style={LARGE}
              text={t('createDefaultExpressionOptionsText')}
            />
            {listIds.length > 1 && (
              <IconButton
                className="btn-danger"
                icon="trash"
                onClick={() =>
                  removeAfterPrompt(list?.length ?? 0, storeId, () => {
                    send({ storeId, type: 'removeList' });
                    const success = `${t('removeListText')}: ${storeId}`;
                    setResult({ success });
                  })
                }
                style={LARGE}
                text={t('removeListText')}
              />
            )}
          </div>
        </div>
        <div className="col-sm col-md-auto px-0">
          <IconButton
            className="btn-secondary"
            icon="plus"
            onClick={() => addInput('GREY')}
            style={LARGE}
            text={t('greyListWordText')}
            title={t('toGreyListText')}
          />
          <IconButton
            className="btn-primary"
            icon="plus"
            onClick={() => addInput('WHITE')}
            style={LARGE}
            text={t('whiteListWordText')}
            title={t('toWhiteListText')}
          />
        </div>
      </div>
      {banners}
      {listIds.length > 1 && (
        <ListTabs current={storeId} ids={listIds} onOpen={setChosenList} />
      )}
      <div
        className="row"
        style={{ height: 'calc(100vh - 210px)', overflow: 'auto' }}
      >
        {rules.length > 0 ? (
          <ExpressionTable rules={rules} title={t('domainExpressionsText')} />
        ) : (
          <span>
            {t(
              query.trim() === ''
                ? 'noExpressionsText'
                : 'noSearchExpressionsFound',
            )}
          </span>
        )}
      </div>
    </div>
  );
};
