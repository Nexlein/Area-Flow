// Tests of the translations: which language is chosen, how texts are read and switched, and that both dictionaries stay in step.
import { render, screen } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { en, type Messages } from '../src/shared/i18n/en.ts';
import { fr } from '../src/shared/i18n/fr.ts';
import { I18nProvider, detectLocale, useI18n } from '../src/shared/i18n/i18n.tsx';

function Probe() {
  const { t, setLocale } = useI18n();
  return (
    <>
      <p>{t('ui.language.label')}</p>
      <p>{t('gallery.saved', { name: 'Ada' })}</p>
      <button type="button" onClick={() => setLocale('fr')}>
        Français
      </button>
    </>
  );
}

test('a stored choice wins over the browser languages', () => {
  expect(detectLocale('fr', ['en-US'])).toBe('fr');
});

test('without a stored choice, the first supported browser language is used, whatever its region', () => {
  expect(detectLocale(null, ['de-DE', 'fr-CA', 'en'])).toBe('fr');
});

test('English is the fallback for unsupported languages and unknown stored values', () => {
  expect(detectLocale(null, ['de-DE'])).toBe('en');
  expect(detectLocale('xx', [])).toBe('en');
});

test('texts are read in the detected language, with their placeholders filled', () => {
  render(() => (
    <I18nProvider>
      <Probe />
    </I18nProvider>
  ));

  expect(screen.getByText('Language')).toBeInTheDocument();
  expect(screen.getByText('Profile saved for Ada.')).toBeInTheDocument();
  expect(document.documentElement).toHaveAttribute('lang', 'en');
});

test('switching language updates the texts and the page language, and is remembered', async () => {
  render(() => (
    <I18nProvider>
      <Probe />
    </I18nProvider>
  ));

  await userEvent.click(screen.getByRole('button', { name: 'Français' }));

  expect(screen.getByText('Langue')).toBeInTheDocument();
  expect(screen.getByText('Profil enregistré pour Ada.')).toBeInTheDocument();
  expect(document.documentElement).toHaveAttribute('lang', 'fr');
  expect(localStorage.getItem('area-flow.locale')).toBe('fr');
});

test('using a text outside the provider fails loudly', () => {
  expect(() => render(() => <Probe />)).toThrow('useI18n must be used inside <I18nProvider>');
});

test('both languages have the same keys, no empty text, and the same placeholders', () => {
  const placeholders = (text: string) =>
    [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

  expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  for (const key of Object.keys(en) as (keyof Messages)[]) {
    expect(fr[key], key).not.toBe('');
    expect(placeholders(fr[key]), key).toEqual(placeholders(en[key]));
  }
});

// Checked by `tsc`, not at run time: a dictionary missing a key, or a text called without its placeholder, does not compile.
export function typeChecks(t: ReturnType<typeof useI18n>['t']): void {
  // @ts-expect-error every key of the English dictionary is required
  const incomplete: Messages = { 'ui.language.label': 'Langue' };
  // @ts-expect-error `gallery.saved` needs its `name` placeholder
  t('gallery.saved');
  void incomplete;
}
