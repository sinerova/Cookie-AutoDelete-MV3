/* istanbul ignore file: React-redux init */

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
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import type { Store } from 'redux';
import { createUIStore } from '../../redux/StoreBridge';
import ErrorBoundary from '../common_components/ErrorBoundary';
import { followStoreTheme, initTheme } from '../theme';
import App from './App';

initTheme();

async function initApp() {
  // The store resolves once the background has sent the state (and reconnects if
  // it sleeps). The active tab is looked up meanwhile.
  const [uiStore, tabs] = await Promise.all([
    createUIStore(),
    browser.tabs.query({ active: true, currentWindow: true }).catch(() => []),
  ]);
  const store = uiStore as unknown as Store;
  followStoreTheme(store);
  const mountNode = document.createElement('div');
  document.body.appendChild(mountNode);

  createRoot(mountNode).render(
    <Provider store={store}>
      <ErrorBoundary>
        <App initialTab={tabs[0]} />
      </ErrorBoundary>
    </Provider>,
  );
}

initApp();
