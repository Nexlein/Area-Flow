// Translations of the clients: picks the language, serves its texts to every screen, and keeps the page's `lang` in step.
import {
  createContext,
  createEffect,
  createSignal,
  useContext,
  type Accessor,
  type ParentProps,
} from 'solid-js';
import { en, type Messages } from './en.ts';
import { fr } from './fr.ts';

const dictionaries = { en, fr } satisfies Record<string, Messages>;

/** A language the clients are written in. */
export type Locale = keyof typeof dictionaries;

/** Each language named in itself, so readers find theirs whatever the current language. */
export const localeNames: Readonly<Record<Locale, string>> = { en: 'English', fr: 'Français' };

export type MessageKey = keyof Messages;

/** The `{name}` placeholders of an English text, as a union of their names. */
type Placeholders<Text extends string> = Text extends `${string}{${infer Name}}${infer Rest}`
  ? Name | Placeholders<Rest>
  : never;

/** No argument for a text without placeholders; otherwise a value for each one. */
type Params<Key extends MessageKey> = [Placeholders<(typeof en)[Key]>] extends [never]
  ? []
  : [params: Record<Placeholders<(typeof en)[Key]>, string | number>];

/** A key whose text has no placeholder: one a table can hold and `t(key)` translates alone. */
export type PlainMessageKey = {
  [Key in MessageKey]: Params<Key> extends [] ? Key : never;
}[MessageKey];

export type Translate = <Key extends MessageKey>(key: Key, ...params: Params<Key>) => string;

export interface I18n {
  locale: Accessor<Locale>;
  /** Switches every text and the page language, and remembers the choice on this device. */
  setLocale: (locale: Locale) => void;
  t: Translate;
}

const STORAGE_KEY = 'area-flow.locale';

/** Whether a stored or chosen value is one of our languages. */
export function isLocale(value: string | null): value is Locale {
  return value !== null && Object.hasOwn(dictionaries, value);
}

/** The stored choice, else the first browser language we support (region ignored), else English. */
export function detectLocale(stored: string | null, browserLanguages: readonly string[]): Locale {
  if (isLocale(stored)) return stored;
  for (const tag of browserLanguages) {
    const language = tag.split('-')[0]?.toLowerCase() ?? null;
    if (isLocale(language)) return language;
  }
  return 'en';
}

// Storage can throw (disabled cookies, private mode): the language then lasts until the page reloads
function readStoredLocale(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeLocale(locale: Locale): void {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Same as above: nothing to remember the choice in
  }
}

/** Fills `{name}` placeholders with data; the text is never evaluated, and an unknown placeholder stays as written. */
function fill(text: string, params: Readonly<Record<string, string | number>> | undefined): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : placeholder,
  );
}

const I18nContext = createContext<I18n>();

export function I18nProvider(props: ParentProps) {
  const [locale, setLocaleSignal] = createSignal(
    // Some WebViews leave `languages` empty and only fill `language`
    detectLocale(
      readStoredLocale(),
      navigator.languages?.length ? navigator.languages : [navigator.language],
    ),
  );

  // WCAG 3.1.1: screen readers pick their voice from the page language
  createEffect(() => {
    document.documentElement.lang = locale();
  });

  const i18n: I18n = {
    locale,
    setLocale(next) {
      setLocaleSignal(() => next);
      storeLocale(next);
    },
    t: (key, ...params) => fill(dictionaries[locale()][key], params[0]),
  };

  return <I18nContext.Provider value={i18n}>{props.children}</I18nContext.Provider>;
}

/** The current language and its texts; reading `t(...)` in JSX updates the text when the language changes. */
export function useI18n(): I18n {
  const i18n = useContext(I18nContext);
  if (!i18n) throw new Error('useI18n must be used inside <I18nProvider>');
  return i18n;
}
