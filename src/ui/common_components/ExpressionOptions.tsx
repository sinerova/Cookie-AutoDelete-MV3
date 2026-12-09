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

import ipaddr from 'ipaddr.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import * as React from 'react';
import { connect } from 'react-redux';
import { Dispatch } from 'redux';
import { updateExpressionUI } from '../../redux/Actions';
import {
  getSupportedSiteDataTypes,
  isChrome,
  isFirefox,
  isFirefoxNotAndroid,
  returnOptionalCookieAPIAttributes,
} from '../../services/Libs';
import { ReduxAction } from '../../typings/ReduxConstants';
import { toggleSiteData } from '../UILibs';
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

const styles = {
  checkbox: {
    marginRight: '5px',
  },
};

const trimDotAndStar = (str: string) => {
  const trimmed = str.replace(/^[.*]+|[.*]+$/g, '');
  if (trimmed === '') return undefined;
  return trimmed;
};

class ExpressionOptions extends React.Component<ExpressionOptionsProps> {
  public state = new InitialState();

  public async componentDidMount() {
    if (this.props.expression.cleanAllCookies === false) {
      await this.getAllCookies();
    }
  }
  /** Converts an expression default storeId to the defaults of the browser */
  public toPublicStoreId(storeId: string) {
    if (storeId === 'default' && isChrome(this.props.cache)) {
      return '0';
    }
    if (storeId === 'default' && isFirefox(this.props.cache)) {
      return 'firefox-default';
    }
    return storeId;
  }

  public async getAllCookies() {
    const { cache, expression } = this.props;
    const exp = expression.expression;
    const partitionFilter =
      isChrome(cache) || isFirefox(cache) ? { partitionKey: {} } : {};
    const stateLike = { cache };
    let cookies: browser.cookies.CookieProperties[] = [];
    if (exp.startsWith('/') && exp.endsWith('/')) {
      // Treat expression as regular expression.  Get all cookies then regex domain.
      const allCookies = await browser.cookies.getAll(
        returnOptionalCookieAPIAttributes(stateLike, {
          ...partitionFilter,
          storeId: this.toPublicStoreId(expression.storeId),
        }),
      );
      try {
        if (exp.slice(1).startsWith('file:')) {
          // Regex with Local Directories
          const regExp = new RegExp(exp.slice(8, -1)); // take out file://
          cookies = allCookies.filter(
            (cookie) => cookie.domain === '' && regExp.test(cookie.path),
          );
        } else {
          const regExp = new RegExp(exp.slice(1, -1));
          cookies = allCookies.filter((cookie) => regExp.test(cookie.domain));
        }
      } catch {
        cookies = [];
      }
    } else if (exp.startsWith('file:')) {
      const allCookies = await browser.cookies.getAll(
        returnOptionalCookieAPIAttributes(stateLike, {
          ...partitionFilter,
          storeId: this.toPublicStoreId(expression.storeId),
        }),
      );
      try {
        const regExp = new RegExp(exp.slice(7)); // take out file://
        cookies = allCookies.filter(
          (cookie) => cookie.domain === '' && regExp.test(cookie.path),
        );
      } catch {
        cookies = [];
      }
    } else {
      let cidrEXP: [ipaddr.IPv4 | ipaddr.IPv6, number];
      let allCookies;
      try {
        // Check if expression was a CIDR Notation
        cidrEXP = ipaddr.parseCIDR(exp);
        allCookies = await browser.cookies.getAll(
          returnOptionalCookieAPIAttributes(stateLike, {
            ...partitionFilter,
            storeId: this.toPublicStoreId(expression.storeId),
          }),
        );
      } catch {
        // Not valid CIDR.  Proceed with default fetch.  Also applies to IP Addresses with no CIDR.
        cookies = await browser.cookies.getAll(
          returnOptionalCookieAPIAttributes(stateLike, {
            ...partitionFilter,
            domain: `${trimDotAndStar(exp)}${exp.endsWith('.') ? '.' : ''}`,
            storeId: this.toPublicStoreId(expression.storeId),
          }),
        );
      }
      if (allCookies) {
        cookies = allCookies.filter((cookie) => {
          try {
            // eslint-disable-next-line @typescript-eslint/ban-ts-comment
            // @ts-ignore Union types of IPv4 and IPv6 not compatible.
            return ipaddr.parse(cookie.domain).match(cidrEXP);
          } catch {
            // Cookie domain is not an IP Address
            return false;
          }
        });
      }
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
    ).sort((a, b) => a.localeCompare(b));
    return cookieNames.map((name) => {
      const checked = cookieNamesSet.has(name);
      const key = `${expression.id}-${name}`;
      const toggle = () => {
        onUpdateExpression({
          ...expression,
          cookieNames: checked
            ? originalCookieNames.filter((cookieName) => cookieName !== name)
            : [...originalCookieNames, name],
        });
      };
      return (
        <div style={{ marginLeft: '20px' }} key={key} className={'checkbox'}>
          <span
            id={key}
            className={'addHover'}
            role="checkbox"
            tabIndex={0}
            aria-checked={checked}
            aria-labelledby={`${key}-label`}
            onClick={toggle}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                toggle();
              }
            }}
          >
            <FontAwesomeIcon
              style={styles.checkbox}
              size={'lg'}
              icon={['far', checked ? 'square-check' : 'square']}
              aria-hidden="true"
            />
            <label id={`${key}-label`}>{name}</label>
          </span>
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
    const toggle = () => this.toggleCleanSiteData(cleanData, !checked);
    return (
      <div className={'checkbox'}>
        <span
          id={keyID}
          className={'addHover'}
          role={'checkbox'}
          tabIndex={0}
          aria-checked={!checked}
          aria-labelledby={`${keyID}-label`}
          onClick={toggle}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              toggle();
            }
          }}
        >
          <FontAwesomeIcon
            icon={['far', checked ? 'square' : 'square-check']}
            style={styles.checkbox}
            size={'lg'}
            aria-hidden="true"
          />
          <label id={`${keyID}-label`}>
            {browser.i18n.getMessage(localeText)}
          </label>
        </span>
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
    const toggleKeepAll = () => this.toggleCleanAllCookies(!keepAllChecked);
    return (
      <div>
        {canCleanSiteData &&
          getSupportedSiteDataTypes(cache).map((siteData) => (
            <React.Fragment key={siteData}>
              {this.createSiteDataCheckbox(siteData)}
            </React.Fragment>
          ))}
        <div className={'checkbox'}>
          <span
            id={keyCleanAllCookies}
            className={'addHover'}
            role="checkbox"
            tabIndex={0}
            aria-checked={keepAllChecked}
            aria-labelledby={`${keyCleanAllCookies}-label`}
            onClick={toggleKeepAll}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                toggleKeepAll();
              }
            }}
          >
            <FontAwesomeIcon
              style={styles.checkbox}
              size={'lg'}
              icon={['far', keepAllChecked ? 'square-check' : 'square']}
              aria-hidden="true"
            />
            <label id={`${keyCleanAllCookies}-label`}>
              {browser.i18n.getMessage(
                `keepAllCookies${
                  expression.listType === ListType.GREY ? 'Grey' : ''
                }Text`,
              )}
            </label>
          </span>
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
