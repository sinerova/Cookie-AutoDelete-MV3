/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */
import {
  iconPath,
  setGlobalIcon,
} from '../../src/services/BrowserActionService';

describe('BrowserActionService', () => {
  beforeEach(() => {
    global.browser.runtime.getURL.mockImplementation(
      (path: string) => `chrome-extension://id/${path}`,
    );
    global.browser.tabs.query.mockResolvedValue([{ id: 7 }] as never);
  });

  it('iconPath() gives the full extension URL, which Chrome needs in a service worker in a subfolder', () => {
    expect(iconPath()).toBe('chrome-extension://id/icons/icon_48.png');
    expect(iconPath('_greyscale')).toBe(
      'chrome-extension://id/icons/icon_48_greyscale.png',
    );
  });

  it('setGlobalIcon() never passes a relative path to action.setIcon', async () => {
    await setGlobalIcon(false);
    const paths = global.browser.action.setIcon.mock.calls.map(
      (c: [{ path: { 48: string } }]) => c[0].path[48],
    );
    expect(paths).toHaveLength(2);
    paths.forEach((p: string) =>
      expect(p).toBe('chrome-extension://id/icons/icon_48_greyscale.png'),
    );
  });
});
