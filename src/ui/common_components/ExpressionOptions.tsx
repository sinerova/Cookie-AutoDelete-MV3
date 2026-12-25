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
import { ListType, SiteDataType } from '../../typings/Enums';

import * as React from 'react';
import { connect } from 'react-redux';
import { Dispatch } from 'redux';
import { updateExpressionUI } from '../../redux/Actions';
import { prepareCookie } from '../../services/CleanupService';
import {
  CADCOOKIENAME,
  getMatchedExpressions,
  isChrome,
  isFirefox,
  isFirefoxNotAndroid,
  normalizeExpression,
  returnOptionalCookieAPIAttributes,
  SITEDATATYPES,
} from '../../services/Libs';
import { ReduxAction } from '../../typings/ReduxConstants';
import { toggleSiteData } from '../UILibs';
import Checkbox from './Checkbox';
interface DispatchProps {
  onUpdateExpression: (payload: Expression) => void;
}
interface StateProps {
  cache: CacheMap;
}
interface OwnProps {
  expression: Expression;
}

class InitialState {
  public cookies: browser.cookies.CookieProperties[] = [];
}

type ExpressionOptionsProps = OwnProps & DispatchProps & StateProps;

class ExpressionOptions extends React.PureComponent<
  ExpressionOptionsProps,
  InitialState
> {
  public state = new InitialState();

  public async componentDidMount() {
    if (this.props.expression.cleanAllCookies === false) {
      await this.getAllCookies();
    }
  }
  /** Converts an expression default storeId to the defaults of the browser */
  public toPublicStoreId(storeId: string) {
    if (isChrome(this.props.cache)) {
      return storeId === 'private' ? '1' : '0';
    }
    if (storeId === 'default' && isFirefox(this.props.cache)) {
      return 'firefox-default';
    }
    return storeId;
  }

  public async getAllCookies() {
    const { cache, expression } = this.props;
    const exp = normalizeExpression(expression.expression);
    const getAll = (details: { domain?: string } = {}) =>
      browser.cookies.getAll(
        returnOptionalCookieAPIAttributes(
          { cache },
          {
            ...details,
            // Include partitioned cookies.
            partitionKey: {},
            storeId: this.toPublicStoreId(expression.storeId),
          },
        ),
      );
    let cookies: browser.cookies.CookieProperties[];
    if (exp.startsWith('file:')) {
      const path = exp.slice(7); // take out file://
      try {
        const regExp = new RegExp(path);
        cookies = (await getAll()).filter(
          (cookie) => cookie.domain === '' && regExp.test(cookie.path),
        );
      } catch {
        cookies = [];
      }
    } else {
      // The browser can only look up a plain domain. Regular expressions, other
      // wildcards, IP ranges and IPv6 addresses, which have several notations,
      // need every cookie of the store.
      const domain = exp.replace(/^\*\./, '');
      const found = await getAll(/[*/:]/.test(domain) ? {} : { domain });
      // Decide like a cleanup does, so the list has exactly the cookies it asks about.
      const lists = { own: [expression] };
      cookies = found.filter((cookie) => {
        const { hostname } = prepareCookie(cookie);
        return (
          hostname !== '' &&
          getMatchedExpressions(lists, 'own', hostname).length > 0
        );
      });
    }
    this.setState({ cookies });
  }

  public createCookieList(
    cookies: browser.cookies.CookieProperties[],
    expression: Expression,
  ) {
    const { onUpdateExpression } = this.props;
    const originalCookieNames = expression.cookieNames || [];
    const cookieNamesSet = new Set(originalCookieNames);
    const cookieNames = Array.from(
      new Set([
        ...(expression.cookieNames || []),
        ...cookies.map((a) => a.name),
      ]),
    )
      // Our own marker cookie is not one of the site's.
      .filter((name) => name !== CADCOOKIENAME)
      .sort((a, b) => a.localeCompare(b));
    return cookieNames.map((name) => {
      const checked = cookieNamesSet.has(name);
      const key = `${expression.id}-${name}`;
      return (
        <div style={{ marginLeft: '20px' }} key={key} className={'checkbox'}>
          <Checkbox
            id={key}
            checked={checked}
            text={name}
            onToggle={() =>
              onUpdateExpression({
                ...expression,
                cookieNames: checked
                  ? originalCookieNames.filter(
                      (cookieName) => cookieName !== name,
                    )
                  : [...originalCookieNames, name],
              })
            }
          />
        </div>
      );
    });
  }

  public toggleCleanAllCookies(checked: boolean) {
    const { expression, onUpdateExpression } = this.props;
    if (expression.cleanAllCookies !== false) {
      this.getAllCookies();
    }
    onUpdateExpression({
      ...expression,
      cleanAllCookies: checked,
    });
  }

  public toggleCleanSiteData(key: SiteDataType, canClean: boolean) {
    const { expression, onUpdateExpression } = this.props;
    onUpdateExpression({
      ...expression,
      cleanSiteData: toggleSiteData(expression.cleanSiteData, key, canClean),
    });
  }

  /**
   * Use for all Site Data Type except cleanAllCookies and Cookies
   * @param cleanData In Expression Type, the site data to clean (SiteDataType enum). Check Expression Type for cleanType.  Case Sensitive.
   */
  public createSiteDataCheckbox(cleanData: SiteDataType) {
    const { expression } = this.props;
    const cleanType = `clean${cleanData}`;
    const keyID = `${expression.id}-${cleanType}`;
    // undefined will be false to keep them.
    const checked = expression.cleanSiteData
      ? expression.cleanSiteData.includes(cleanData)
      : false;
    const localeKeyPart =
      cleanData === SiteDataType.LOCALSTORAGE ? 'Localstorage' : cleanData;
    const localeText = ((lt: ListType) => {
      switch (lt) {
        case ListType.WHITE:
          return `keep${localeKeyPart}Text`;
        case ListType.GREY:
          return `keep${localeKeyPart}GreyText`;
        default:
          return '';
      }
    })(expression.listType);
    // The box reads "keep ...", so it is ticked while the data is not cleaned.
    return (
      <div className={'checkbox'}>
        <Checkbox
          id={keyID}
          checked={!checked}
          text={browser.i18n.getMessage(localeText)}
          onToggle={() => this.toggleCleanSiteData(cleanData, !checked)}
        />
      </div>
    );
  }

  public render() {
    const { cookies } = this.state;
    const { cache, expression } = this.props;
    const keyCleanAllCookies = `${expression.id}-cleanAllCookies`;
    const canCleanSiteData =
      !expression.expression.startsWith('file:') &&
      (isFirefoxNotAndroid(cache) || isChrome(cache));

    const dropList = expression.cleanAllCookies === false;
    const keepAllChecked =
      expression.cleanAllCookies === undefined || expression.cleanAllCookies;
    return (
      <div>
        {canCleanSiteData &&
          SITEDATATYPES.map((siteData) => (
            <React.Fragment key={siteData}>
              {this.createSiteDataCheckbox(siteData)}
            </React.Fragment>
          ))}
        <div className={'checkbox'}>
          <Checkbox
            id={keyCleanAllCookies}
            checked={keepAllChecked}
            text={browser.i18n.getMessage(
              `keepAllCookies${
                expression.listType === ListType.GREY ? 'Grey' : ''
              }Text`,
            )}
            onToggle={() => this.toggleCleanAllCookies(!keepAllChecked)}
          />
        </div>
        {dropList && (
          <div style={{ maxHeight: '150px', overflow: 'auto' }}>
            {this.createCookieList(cookies, expression)}
          </div>
        )}
      </div>
    );
  }
}

const mapStateToProps = (state: State) => ({
  cache: state.cache,
});

const mapDispatchToProps = (dispatch: Dispatch<ReduxAction>) => ({
  onUpdateExpression(payload: Expression) {
    dispatch(updateExpressionUI(payload));
  },
});

export default connect(mapStateToProps, mapDispatchToProps)(ExpressionOptions);
