// Light or dark theme of the clients: the person's choice on this device, else their system's, set on the page root for tokens.css.
import {
  createContext,
  createEffect,
  createSignal,
  onCleanup,
  useContext,
  type Accessor,
  type ParentProps,
} from 'solid-js';

export type Theme = 'light' | 'dark';

export interface Themes {
  /** The theme the page shows now. */
  theme: Accessor<Theme>;
  /** Switches to the other theme and remembers it on this device; the system's setting no longer applies after that. */
  toggle: () => void;
}

const STORAGE_KEY = 'area-flow.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function isTheme(value: string | null): value is Theme {
  return value === 'light' || value === 'dark';
}

// Storage can throw (disabled cookies, private mode): the choice then lasts until the page reloads, as the language's does
function readStoredTheme(): Theme | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isTheme(stored) ? stored : null;
  } catch {
    return null;
  }
}

function storeTheme(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Nothing to remember the choice in
  }
}

// matchMedia is missing in some test environments: a light system then
function systemQuery(): MediaQueryList | undefined {
  return window.matchMedia?.(DARK_QUERY);
}

const ThemeContext = createContext<Themes>();

export function ThemeProvider(props: ParentProps) {
  const query = systemQuery();
  const [chosen, setChosen] = createSignal(readStoredTheme());
  const [systemDark, setSystemDark] = createSignal(query?.matches ?? false);

  // While the person has not chosen, the page follows the system as it changes (a laptop going dark at sunset)
  const follow = (event: MediaQueryListEvent) => setSystemDark(event.matches);
  query?.addEventListener?.('change', follow);
  onCleanup(() => query?.removeEventListener?.('change', follow));

  const theme = (): Theme => chosen() ?? (systemDark() ? 'dark' : 'light');

  // tokens.css reads it: `:root[data-theme='dark']` holds the night values of every colour
  createEffect(() => {
    document.documentElement.dataset.theme = theme();
  });

  const themes: Themes = {
    theme,
    toggle() {
      const next: Theme = theme() === 'dark' ? 'light' : 'dark';
      setChosen(next);
      storeTheme(next);
    },
  };

  return <ThemeContext.Provider value={themes}>{props.children}</ThemeContext.Provider>;
}

/** The current theme and the way to switch it. */
export function useTheme(): Themes {
  const themes = useContext(ThemeContext);
  if (!themes) throw new Error('useTheme must be used inside <ThemeProvider>');
  return themes;
}
