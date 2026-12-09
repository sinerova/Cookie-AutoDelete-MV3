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

interface OwnProps {
  sizeSetting: number;
}

class App extends Component<OwnProps> {
  public state = {
    activeTab: 'tabWelcome',
    settingsURL: '',
    tabId: 0,
  };

  private applyFontSize() {
    document.documentElement.style.fontSize = `${
      Number(this.props.sizeSetting) || 16
    }px`;
  }

  // Gets the url hash and switches to that sidebar tab
  public async componentDidMount() {
    this.applyFontSize();
    const tab = await browser.tabs.getCurrent();
    if (!tab) return;
    let nextTab = 'tabWelcome';
    try {
      const hash = new URL(tab.url || '').hash.slice(1);
      if (VALID_TABS.has(hash)) nextTab = hash;
    } catch {
      // Ignore malformed URL and fall back to welcome tab.
    }
    this.setState({
      activeTab: nextTab,
      settingsURL: tab.url || '',
      tabId: tab.id ?? 0,
    });
  }

  public componentDidUpdate(prevProps: OwnProps) {
    if (prevProps.sizeSetting !== this.props.sizeSetting) {
      this.applyFontSize();
    }
  }

  // Switch tabs and appends the hash of the tab name in the url
  public switchTabs(newActiveTab: string) {
    if (!VALID_TABS.has(newActiveTab)) return;
    this.setState({
      activeTab: newActiveTab,
    });
    if (this.state.settingsURL && this.state.tabId) {
      try {
        const newUrl = new URL(this.state.settingsURL);
        newUrl.hash = newActiveTab;
        void browser.tabs.update(this.state.tabId, {
          url: newUrl.href,
        });
        return;
      } catch {
        // Fall through to history update.
      }
    }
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
