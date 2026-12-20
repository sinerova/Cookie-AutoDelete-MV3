/**
 * Copyright (c) 2017-2022 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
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
import { ListType } from '../../typings/Enums';

import {
  ChangeEvent,
  Component,
  CSSProperties,
  FocusEvent,
  KeyboardEvent,
  memo,
} from 'react';
import { connect } from 'react-redux';
import { Dispatch } from 'redux';
import { removeExpressionUI, updateExpressionUI } from '../../redux/Actions';
import { validateExpressionDomain } from '../../services/Libs';
import { ReduxAction } from '../../typings/ReduxConstants';
import ExpressionOptions from './ExpressionOptions';
import IconButton from './IconButton';

const styles = {
  removeCell: {
    textAlign: 'center',
  },
  editInput: {
    margin: 0,
  },
  stopEditingButton: {
    float: 'left',
    marginTop: '8px',
    width: '45%',
  },
  saveButton: {
    float: 'right',
    marginTop: '8px',
    width: '45%',
  },
  expressionTextarea: {
    margin: 0,
    overflowX: 'scroll',
    paddingLeft: '5px',
    paddingRight: '5px',
    resize: 'none',
    whiteSpace: 'nowrap',
  },
  rowHoverButton: {
    marginTop: '5px',
    width: '100%',
  },
  optionsWrapper: {
    verticalAlign: 'middle',
  },
  listTypeWrapper: {
    display: 'block',
    verticalAlign: 'middle',
  },
} satisfies Record<string, CSSProperties>;

interface ExpressionRowProps {
  expression: Expression;
  isEditing: boolean;
  expressionInput?: string;
  invalid?: string;
  editInputRef?: (el: HTMLInputElement | null) => void;
  removeTitle: string;
  editTitle: string;
  stopEditingTitle?: string;
  saveTitle?: string;
  listTypeLabel: string;
  toggleListTitle: string;
  onRemove: (expression: Expression) => void;
  onStartEditing: (expression: Expression) => void;
  onEditChange?: (e: ChangeEvent<HTMLInputElement>) => void;
  onEditFocus?: (e: FocusEvent<HTMLInputElement>) => void;
  onEditKeyUp?: (e: KeyboardEvent<HTMLInputElement>) => void;
  onClearEdit?: () => void;
  onCommitEdit?: () => void;
  onToggleListType: (expression: Expression) => void;
}

const ExpressionRow = memo(function ExpressionRow({
  expression,
  isEditing,
  expressionInput,
  invalid,
  editInputRef,
  removeTitle,
  editTitle,
  stopEditingTitle,
  saveTitle,
  listTypeLabel,
  toggleListTitle,
  onRemove,
  onStartEditing,
  onEditChange,
  onEditFocus,
  onEditKeyUp,
  onClearEdit,
  onCommitEdit,
  onToggleListType,
}: ExpressionRowProps) {
  return (
    <tr>
      <td style={styles.removeCell}>
        <IconButton
          title={removeTitle}
          className="btn-outline-danger"
          iconName="trash"
          onClick={() => {
            onRemove(expression);
          }}
        />
      </td>
      {isEditing ? (
        <td className="editableExpression">
          <input
            ref={editInputRef}
            className="form-control"
            value={expressionInput ?? ''}
            onFocus={onEditFocus}
            onChange={onEditChange}
            onKeyUp={onEditKeyUp}
            type="url"
            autoFocus={true}
            style={styles.editInput}
            formNoValidate={true}
          />
          <div className="invalid-feedback">{invalid}</div>
          <IconButton
            title={stopEditingTitle}
            className="btn-outline-danger"
            iconName="ban"
            styleReact={styles.stopEditingButton}
            onClick={onClearEdit}
          />
          <IconButton
            title={saveTitle}
            className="btn-outline-success"
            iconName="floppy-disk"
            styleReact={styles.saveButton}
            onClick={onCommitEdit}
          />
        </td>
      ) : (
        <td>
          <textarea
            className="form-control form-control-plaintext"
            readOnly={true}
            rows={1}
            value={expression.expression}
            style={styles.expressionTextarea}
          />

          <IconButton
            title={editTitle}
            iconName="pen"
            className="btn-outline-info showOnRowHover"
            styleReact={styles.rowHoverButton}
            onClick={() => {
              onStartEditing(expression);
            }}
          />
        </td>
      )}
      <td>
        <div style={styles.optionsWrapper}>
          <ExpressionOptions expression={expression} />
        </div>
      </td>
      <td>
        <div style={styles.listTypeWrapper}>{listTypeLabel}</div>
        <IconButton
          title={toggleListTitle}
          iconName="arrow-right-arrow-left"
          className="btn-outline-dark showOnRowHover"
          styleReact={styles.rowHoverButton}
          onClick={() => onToggleListType(expression)}
        />
      </td>
    </tr>
  );
});

class EmptyState {
  public expressionInput = '';
  public editMode = false;
  public id: string | undefined = '';
  public invalid = '';
}

interface OwnProps {
  expressions: ReadonlyArray<Expression>;
  expressionColumnTitle: string;
  storeId: string;
  emptyElement: React.JSX.Element;
}

interface DispatchProps {
  onRemoveExpression: (payload: Expression) => void;
  onUpdateExpression: (payload: Expression) => void;
}

type ExpressionTableProps = DispatchProps & OwnProps;

class ExpressionTable extends Component<ExpressionTableProps, EmptyState> {
  private editInput: HTMLInputElement | undefined | null;
  constructor(props: ExpressionTableProps) {
    super(props);
    this.state = new EmptyState();
  }

  public startEditing(expression: Expression) {
    this.setState({
      editMode: true,
      expressionInput: expression.expression,
      id: expression.id,
      invalid: '',
    });
  }

  public componentDidUpdate() {
    if (
      this.editInput &&
      this.state.editMode &&
      document.activeElement !== document.getElementById('formText')
    ) {
      this.editInput.focus();
    }
  }

  public moveCaretToEnd(e: any) {
    const tempValue = e.target.value;
    e.target.value = '';
    e.target.value = tempValue;
  }

  public clearEdit() {
    if (this.editInput) {
      if (this.editInput.parentElement) {
        this.editInput.parentElement.classList.remove('was-validated');
      }
      this.editInput.setCustomValidity('');
      this.editInput.checkValidity();
      this.editInput = undefined;
    }
    this.setState(new EmptyState());
  }

  public commitEdit() {
    if (!this.validateEdit()) return;
    const original = (this.props.expressions || []).find(
      (expression) => expression.id === this.state.id,
    );
    if (original) {
      this.props.onUpdateExpression({
        ...original,
        expression: this.state.expressionInput,
        storeId: this.props.storeId,
      });
    }
    this.setState(new EmptyState());
    this.editInput = undefined;
  }

  public validateEdit(): boolean {
    if (!this.state.editMode || !this.editInput || !this.state.id) return false;
    const result = validateExpressionDomain(
      this.state.expressionInput.trim(),
    ).trim();
    if (result) {
      // validation failed.
      return this.setInvalid(result);
    }
    // Past this point, presume valid expression entry.
    this.editInput.setCustomValidity('');
    if (this.editInput.parentElement) {
      this.editInput.parentElement.classList.remove('was-validated');
    }
    this.editInput.checkValidity();
    return true;
  }

  private setEditInputRef = (c: HTMLInputElement | null) => {
    this.editInput = c;
  };

  private handleRemove = (expression: Expression) => {
    this.props.onRemoveExpression(expression);
  };

  private handleStartEditing = (expression: Expression) => {
    this.startEditing(expression);
  };

  private handleEditChange = (e: ChangeEvent<HTMLInputElement>) => {
    this.setState({
      expressionInput: e.target.value,
    });
  };

  private handleEditFocus = (e: FocusEvent<HTMLInputElement>) => {
    this.moveCaretToEnd(e);
  };

  private handleEditKeyUp = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key.toLowerCase().includes('enter')) {
      this.commitEdit();
    } else if (e.key.toLowerCase().includes('escape')) {
      this.clearEdit();
    }
  };

  private handleClearEdit = () => {
    this.clearEdit();
  };

  private handleCommitEdit = () => {
    this.commitEdit();
  };

  private handleToggleListType = (expression: Expression) => {
    this.props.onUpdateExpression({
      ...expression,
      listType:
        expression.listType === ListType.GREY ? ListType.WHITE : ListType.GREY,
    });
  };

  public render() {
    const { expressionColumnTitle, emptyElement } = this.props;
    const { editMode, id, expressionInput, invalid } = this.state;
    const expressions =
      this.props.expressions === undefined ? [] : this.props.expressions;

    if (expressions.length === 0) {
      return emptyElement;
    }

    const removeTitle = browser.i18n.getMessage('removeExpressionText');
    const editTitle = browser.i18n.getMessage('editExpressionText');
    const stopEditingTitle = editMode
      ? browser.i18n.getMessage('stopEditingText')
      : undefined;
    const saveTitle = editMode
      ? browser.i18n.getMessage('saveExpressionText')
      : undefined;
    const whiteListWord = browser.i18n.getMessage('whiteListWordText');
    const greyListWord = browser.i18n.getMessage('greyListWordText');
    const toggleToGreyTitle = browser.i18n.getMessage(
      'toggleToGreyListWordText',
    );
    const toggleToWhiteTitle = browser.i18n.getMessage(
      'toggleToWhiteListWordText',
    );

    return (
      <table className="table table-striped table-hover table-bordered">
        <thead>
          <tr>
            <th scope="col" />
            <th scope="col">{expressionColumnTitle}</th>
            <th scope="col">{browser.i18n.getMessage('optionsText')}</th>
            <th scope="col">{browser.i18n.getMessage('listTypeText')}</th>
          </tr>
        </thead>
        <tbody className="expressionTable">
          {expressions.map((expression) => {
            const isEditing = editMode && id === expression.id;
            const isWhite = expression.listType === ListType.WHITE;
            return (
              <ExpressionRow
                key={
                  expression.id ||
                  `${expression.expression}-${expression.listType}`
                }
                expression={expression}
                isEditing={isEditing}
                expressionInput={isEditing ? expressionInput : undefined}
                invalid={isEditing ? invalid : undefined}
                editInputRef={isEditing ? this.setEditInputRef : undefined}
                removeTitle={removeTitle}
                editTitle={editTitle}
                stopEditingTitle={isEditing ? stopEditingTitle : undefined}
                saveTitle={isEditing ? saveTitle : undefined}
                listTypeLabel={isWhite ? whiteListWord : greyListWord}
                toggleListTitle={
                  isWhite ? toggleToGreyTitle : toggleToWhiteTitle
                }
                onRemove={this.handleRemove}
                onStartEditing={this.handleStartEditing}
                onEditChange={isEditing ? this.handleEditChange : undefined}
                onEditFocus={isEditing ? this.handleEditFocus : undefined}
                onEditKeyUp={isEditing ? this.handleEditKeyUp : undefined}
                onClearEdit={isEditing ? this.handleClearEdit : undefined}
                onCommitEdit={isEditing ? this.handleCommitEdit : undefined}
                onToggleListType={this.handleToggleListType}
              />
            );
          })}
        </tbody>
      </table>
    );
  }
  private setInvalid(s: string): boolean {
    if (!this.editInput) return false;
    this.setState({
      invalid: s,
    });
    this.editInput.setCustomValidity(s);
    if (this.editInput.parentElement) {
      this.editInput.parentElement.classList.add('was-validated');
    }
    this.editInput.checkValidity();
    // should always return false since we set error above.
    return false;
  }
}

const mapDispatchToProps = (dispatch: Dispatch<ReduxAction>) => ({
  onRemoveExpression(payload: Expression) {
    dispatch(removeExpressionUI(payload));
  },
  onUpdateExpression(payload: Expression) {
    dispatch(updateExpressionUI(payload));
  },
});
export default connect(null, mapDispatchToProps)(ExpressionTable);
