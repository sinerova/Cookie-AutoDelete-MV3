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
import { SettingID } from '../../typings/Enums';

import { Component } from 'react';
import { connect } from 'react-redux';
import ErrorBoundary from '../common_components/ErrorBoundary';
import About from './components/About';
import ActivityLog from './components/ActivityLog';
import HostPermissionBanner from '../common_components/HostPermissionBanner';
import Expressions from './components/Expressions';
import Settings from './components/Settings';
import SideBar from './components/SideBar';
import Welcome from './components/Welcome';

const VALID_TABS = new Set([
  'tabWelcome',
  'tabSettings',
  'tabExpressionList',
  'tabCleanupLog',
  'tabAbout',
]);

// The sidebar tab named in the URL hash (settings.html#tabAbout), if valid.
const tabFromHash = (): string => {
  const hash = window.location.hash.slice(1);
  return VALID_TABS.has(hash) ? hash : 'tabWelcome';
};

interface OwnProps {
  sizeSetting: number;
}

class App extends Component<OwnProps> {
  public state = {
    activeTab: tabFromHash(),
  };

  private applyFontSize() {
    document.documentElement.style.fontSize = `${
      Number(this.props.sizeSetting) || 16
    }px`;
  }

  public componentDidMount() {
    this.applyFontSize();
  }

  public componentDidUpdate(prevProps: OwnProps) {
    if (prevProps.sizeSetting !== this.props.sizeSetting) {
      this.applyFontSize();
    }
  }

  // Switch tabs and keep the tab name in the URL hash, so a reload stays on it.
  // replaceState adds no history entry (nothing restores a tab on Back) and
  // does not scroll to the sidebar element with that id.
  public switchTabs(newActiveTab: string) {
    this.setState({
      activeTab: newActiveTab,
    });
    window.history.replaceState(null, '', `#${newActiveTab}`);
  }

  public render() {
    const { activeTab } = this.state;
    return (
      <div id="layout" className="layout">
        <SideBar
          switchTabs={(tab) => this.switchTabs(tab)}
          activeTab={activeTab}
        />
        <ErrorBoundary>
          <div className="container">
            <HostPermissionBanner />
            {activeTab === 'tabWelcome' ? <Welcome /> : ''}
            {activeTab === 'tabSettings' ? <Settings /> : ''}
            {activeTab === 'tabExpressionList' ? <Expressions /> : ''}
            {activeTab === 'tabCleanupLog' ? <ActivityLog /> : ''}
            {activeTab === 'tabAbout' ? <About /> : ''}
          </div>
        </ErrorBoundary>
      </div>
    );
  }
}

const mapStateToProps = (state: State) => {
  const { settings } = state;
  return {
    sizeSetting: (settings[SettingID.SIZE_SETTING].value as number) || 16,
  };
};

export default connect(mapStateToProps)(App);
