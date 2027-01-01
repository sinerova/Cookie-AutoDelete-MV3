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
import * as React from 'react';
import { connect } from 'react-redux';
import { Dispatch } from 'redux';
import ReleaseNotes from '../ReleaseNotes.json';
import IconButton from '../../common_components/IconButton';
import type { ReduxAction } from '../../../typings/ReduxConstants';
import { resetCookieDeletedCounter } from '../../../redux/Actions';

const displayReleaseNotes = (releases: ReleaseNote[]) => {
  return (
    <div className="col">
      {releases.map((release) => (
        <React.Fragment key={release.version}>
          <span
            style={{
              fontWeight: 'bold',
              marginLeft: '10px',
            }}
          >
            {release.version}
          </span>
          <ul>
            {release.notes.map((element) => (
              <li key={`${release.version}-${element}`}>{element}</li>
            ))}
          </ul>
        </React.Fragment>
      ))}
    </div>
  );
};

interface OwnProps {
  cookieDeletedCounterSession: number;
  cookieDeletedCounterTotal: number;
}

interface DispatchProps {
  onResetCounterButtonClick: () => void;
}

type WelcomeProps = OwnProps & DispatchProps;

const Welcome: React.FunctionComponent<WelcomeProps> = ({
  cookieDeletedCounterTotal,
  cookieDeletedCounterSession,
  onResetCounterButtonClick,
}) => {
  const { releases } = ReleaseNotes as { releases: ReleaseNote[] };
  return (
    <div>
      <h1>{browser.i18n.getMessage('welcomeText')}</h1>

      <p>
        {browser.i18n.getMessage('welcomeMessage', [
          browser.i18n.getMessage('extensionName'),
          cookieDeletedCounterSession.toString(),
          cookieDeletedCounterTotal.toString(),
        ])}
        <IconButton
          iconName="trash"
          text={browser.i18n.getMessage('resetCookieCounterText')}
          title={browser.i18n.getMessage('resetCookieCounterText')}
          onClick={() => onResetCounterButtonClick()}
          className="btn-warning"
        />
      </p>
      <a href="https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/wiki/Documentation">
        <span>{`${browser.i18n.getMessage('documentationText')}`}</span>
      </a>
      <br />
      <a href="https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/wiki/FAQ:-Common-Questions-and-Issues">
        <span>{`${browser.i18n.getMessage('faqText')}`}</span>
      </a>
      <hr />
      <h2>{browser.i18n.getMessage('releaseNotesText')}</h2>

      <div className="row">{displayReleaseNotes(releases.slice(0, 5))}</div>
      <p>
        {browser.i18n.getMessage('oldReleasesText')}{' '}
        <a
          href="https://github.com/sinerova/Cookie-AutoDelete-MV3/releases"
          target="_blank"
          rel="noreferrer"
        >
          GitHub
        </a>
      </p>
    </div>
  );
};

const mapDispatchToProps = (dispatch: Dispatch<ReduxAction>) => ({
  onResetCounterButtonClick() {
    dispatch(resetCookieDeletedCounter());
  },
});

const mapStateToProps = (state: State) => {
  const { cookieDeletedCounterTotal, cookieDeletedCounterSession } = state;
  return {
    cookieDeletedCounterSession,
    cookieDeletedCounterTotal,
  };
};

export default connect(mapStateToProps, mapDispatchToProps)(Welcome);
