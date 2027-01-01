// SPDX-License-Identifier: MIT
import { memo, useState } from 'react';
import { t } from '../../i18n';
import type { Expression } from '../../types';
import { validateExpression } from '../expressionInput';
import { useSend } from '../store';
import { IconButton } from './Buttons';
import { ExpressionOptions } from './ExpressionOptions';

const Editor = ({
  onClose,
  rule,
}: {
  onClose: () => void;
  rule: Expression;
}) => {
  const [draft, setDraft] = useState(rule.expression);
  const [error, setError] = useState('');
  const send = useSend();
  const save = () => {
    // Browsers keep the spaces that are typed around it.
    const expression = draft.trim();
    const reason = validateExpression(expression);
    setError(reason);
    if (reason !== '') return;
    send({ expression: { ...rule, expression }, type: 'updateExpression' });
    onClose();
  };
  return (
    <td className="editableExpression">
      <input
        autoFocus
        className={`form-control ${error ? 'is-invalid' : ''}`}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={({ target }) =>
          target.setSelectionRange(target.value.length, target.value.length)
        }
        onKeyUp={({ key }) => {
          if (key === 'Enter') save();
          if (key === 'Escape') onClose();
        }}
        style={{ margin: 0 }}
        type="url"
        value={draft}
      />
      <div className="invalid-feedback">{error}</div>
      <IconButton
        className="btn-outline-danger"
        icon="ban"
        onClick={onClose}
        style={{ float: 'left', marginTop: '8px', width: '45%' }}
        title={t('stopEditingText')}
      />
      <IconButton
        className="btn-outline-success"
        icon="floppy-disk"
        onClick={save}
        style={{ float: 'right', marginTop: '8px', width: '45%' }}
        title={t('saveExpressionText')}
      />
    </td>
  );
};

const ROW_BUTTON = { marginTop: '5px', width: '100%' };

/** Lists can have thousands of rows: only those that change are rendered again. */
const Row = memo(function Row({
  isEditing,
  onEdit,
  rule,
}: {
  isEditing: boolean;
  onEdit: (id: string | undefined) => void;
  rule: Expression;
}) {
  const send = useSend();
  const { expression, id, listType, storeId } = rule;
  const isWhite = listType === 'WHITE';
  return (
    <tr>
      <td style={{ textAlign: 'center' }}>
        <IconButton
          className="btn-outline-danger"
          icon="trash"
          onClick={() => send({ id, storeId, type: 'removeExpression' })}
          title={t('removeExpressionText')}
        />
      </td>
      {isEditing ? (
        <Editor onClose={() => onEdit(undefined)} rule={rule} />
      ) : (
        <td>
          <textarea
            className="form-control form-control-plaintext"
            readOnly
            rows={1}
            style={{
              margin: 0,
              overflowX: 'scroll',
              paddingLeft: '5px',
              paddingRight: '5px',
              resize: 'none',
              whiteSpace: 'nowrap',
            }}
            value={expression}
          />
          <IconButton
            className="btn-outline-info showOnRowHover"
            icon="pen"
            onClick={() => onEdit(id)}
            style={ROW_BUTTON}
            title={t('editExpressionText')}
          />
        </td>
      )}
      <td>
        <ExpressionOptions rule={rule} />
      </td>
      <td>
        <div>{t(isWhite ? 'whiteListWordText' : 'greyListWordText')}</div>
        <IconButton
          className="btn-outline-dark showOnRowHover"
          icon="arrow-right-arrow-left"
          onClick={() =>
            send({
              expression: { ...rule, listType: isWhite ? 'GREY' : 'WHITE' },
              type: 'updateExpression',
            })
          }
          style={ROW_BUTTON}
          title={t(
            isWhite ? 'toggleToGreyListWordText' : 'toggleToWhiteListWordText',
          )}
        />
      </td>
    </tr>
  );
});

export const ExpressionTable = ({
  rules,
  title,
}: {
  rules: readonly Expression[];
  title: string;
}) => {
  const [editedId, setEditedId] = useState<string>();
  return (
    <table className="table table-striped table-hover table-bordered">
      <thead>
        <tr>
          <th scope="col" />
          <th scope="col">{title}</th>
          <th scope="col">{t('optionsText')}</th>
          <th scope="col">{t('listTypeText')}</th>
        </tr>
      </thead>
      <tbody className="expressionTable">
        {rules.map((rule) => (
          <Row
            isEditing={rule.id === editedId}
            key={rule.id}
            onEdit={setEditedId}
            rule={rule}
          />
        ))}
      </tbody>
    </table>
  );
};
