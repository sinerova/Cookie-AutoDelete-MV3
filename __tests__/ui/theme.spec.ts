import { initialState } from '../../src/redux/State';
import { SettingID } from '../../src/typings/Enums';
import {
  applyTheme,
  followStoreTheme,
  initTheme,
  normalizeTheme,
  resolveTheme,
  THEME_CACHE_KEY,
} from '../../src/ui/theme';

type Listener = () => void;

/** Minimal DOM stand-ins; the jest environment is node. */
const setupDom = (cached: string | null, systemDark: boolean) => {
  const attrs: Record<string, string> = {};
  const storage: Record<string, string> = {};
  if (cached !== null) storage[THEME_CACHE_KEY] = cached;
  let mediaListener: Listener = () => undefined;
  const media = {
    matches: systemDark,
    addEventListener: (_: string, l: Listener) => {
      mediaListener = l;
    },
  };
  Object.assign(global, {
    document: {
      documentElement: {
        setAttribute: (k: string, v: string) => {
          attrs[k] = v;
        },
      },
    },
    window: {
      localStorage: {
        getItem: (k: string) => storage[k] ?? null,
        setItem: (k: string, v: string) => {
          storage[k] = v;
        },
      },
      matchMedia: () => media,
    },
  });
  return {
    attrs,
    storage,
    setSystemDark: (dark: boolean) => {
      media.matches = dark;
      mediaListener();
    },
  };
};

describe('theme', () => {
  afterEach(() => {
    Reflect.deleteProperty(global, 'document');
    Reflect.deleteProperty(global, 'window');
  });

  it('normalizes unknown values to auto', () => {
    expect(normalizeTheme('light')).toBe('light');
    expect(normalizeTheme('dark')).toBe('dark');
    expect(normalizeTheme('auto')).toBe('auto');
    expect(normalizeTheme('sepia')).toBe('auto');
    expect(normalizeTheme(undefined)).toBe('auto');
    expect(normalizeTheme(true)).toBe('auto');
  });

  it('defaults the setting to auto', () => {
    expect(initialState.settings[SettingID.THEME].value).toBe('auto');
  });

  it('resolves auto from the system and keeps explicit choices', () => {
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme('auto', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('applies the theme to the document', () => {
    const dom = setupDom(null, true);
    applyTheme('auto');
    expect(dom.attrs['data-bs-theme']).toBe('dark');
    applyTheme('light');
    expect(dom.attrs['data-bs-theme']).toBe('light');
  });

  it('starts from the cached preference and follows the system in auto', () => {
    const dom = setupDom('auto', false);
    initTheme();
    expect(dom.attrs['data-bs-theme']).toBe('light');
    dom.setSystemDark(true);
    expect(dom.attrs['data-bs-theme']).toBe('dark');
  });

  it('ignores system changes when the user chose a theme', () => {
    const dom = setupDom('light', false);
    initTheme();
    dom.setSystemDark(true);
    expect(dom.attrs['data-bs-theme']).toBe('light');
  });

  it('follows the store, caches the preference and reacts to changes', () => {
    const dom = setupDom(null, false);
    initTheme();
    let value: unknown = 'dark';
    let listener: Listener = () => undefined;
    followStoreTheme({
      getState: () =>
        ({
          settings: { [SettingID.THEME]: { name: 'theme', value } },
        }) as unknown as State,
      subscribe: (l) => {
        listener = l;
      },
    });
    expect(dom.attrs['data-bs-theme']).toBe('dark');
    expect(dom.storage[THEME_CACHE_KEY]).toBe('dark');
    value = 'light';
    listener();
    expect(dom.attrs['data-bs-theme']).toBe('light');
    expect(dom.storage[THEME_CACHE_KEY]).toBe('light');
  });
});
