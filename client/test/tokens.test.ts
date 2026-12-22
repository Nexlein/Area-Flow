// Tests of the v2 colour tokens: each colour meets WCAG AA contrast on the backgrounds it is used on, which jsdom cannot measure on screen.
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { contrast, NON_TEXT, readColourTokens, TEXT } from './support/contrast.ts';

const TOKENS = join(import.meta.dirname, '../src/shared/design/tokens.css');
const themes = {
  light: readColourTokens(TOKENS, 'light'),
  dark: readColourTokens(TOKENS, 'dark'),
} as const;

function token(theme: keyof typeof themes, name: string): string {
  const hex = themes[theme].get(name);
  if (!hex) throw new Error(`No --${name} token in design/tokens.css`);
  return hex;
}

const PAPERS = ['color-bg', 'color-surface', 'color-surface-sunken'];
// The skies (the hero's, and the account slides' dawn and dusk), at their darkest and lightest: their text is always
// --color-text, never the muted grey
const SKY = [
  'color-sky-top',
  'color-sky-bottom',
  'color-dawn-top',
  'color-dawn-bottom',
  'color-dusk-top',
  'color-dusk-bottom',
];
const FEEDBACK = ['danger', 'success', 'warning', 'info'];

const pairs: (readonly [foreground: string, background: string, minimum: number])[] = [
  ...[...PAPERS, ...SKY].map((bg) => ['color-text', bg, TEXT] as const),
  ...PAPERS.map((bg) => ['color-text-muted', bg, TEXT] as const),
  ...PAPERS.map((bg) => ['color-link', bg, TEXT] as const),
  ...PAPERS.map((bg) => ['color-danger', bg, TEXT] as const),
  ['color-on-ink', 'color-ink', TEXT],
  ['color-on-ink', 'color-ink-hover', TEXT],
  ['color-on-danger', 'color-danger', TEXT],
  // A Service's letter on its colour
  ...['timer', 'github', 'discord'].map(
    (service) => ['color-on-brand', `color-brand-${service}`, TEXT] as const,
  ),
  ['color-on-brand', 'color-brand-other', TEXT],
  ['color-on-danger', 'color-danger-hover', TEXT],
  ...FEEDBACK.map((kind) => ['color-text', `color-${kind}-surface`, TEXT] as const),
  ...FEEDBACK.map((kind) => [`color-${kind}`, `color-${kind}-surface`, NON_TEXT] as const),
  // The secondary button's edge, which is what makes it read as a control
  ...PAPERS.map((bg) => ['color-border-strong', bg, NON_TEXT] as const),
  ...[...PAPERS, ...SKY].map((bg) => ['color-focus', bg, NON_TEXT] as const),
  // A form's summary of errors, in the danger colour on its tint
  ['color-danger', 'color-danger-surface', TEXT],
  // The slide picker's bars on the skies: the current one is ink, the others text at half strength, shown by length too
  ...SKY.map((bg) => ['color-ink', bg, NON_TEXT] as const),
  // The switch: its green track against the page when on, and the knob with its check against that track
  ...PAPERS.map((bg) => ['color-switch-on', bg, NON_TEXT] as const),
  ['color-switch-knob', 'color-switch-on', NON_TEXT],
  // The footer's night panel: its headings, its links at rest (and the picker's edge), and the focus ring on it
  ['color-on-night', 'color-night', TEXT],
  ['color-on-night-muted', 'color-night', TEXT],
  ['color-focus', 'color-night', NON_TEXT],
];

// Every pair in both themes: a dark value that fails is caught as surely as a light one
test.each(
  (['light', 'dark'] as const).flatMap((theme) => pairs.map((pair) => [theme, ...pair] as const)),
)('%s: --%s on --%s reaches %d:1', (theme, foreground, background, minimum) => {
  expect(contrast(token(theme, foreground), token(theme, background))).toBeGreaterThanOrEqual(
    minimum,
  );
});

test('the dark theme gives every colour a night value, so none is left light by mistake', () => {
  const stillLight = [...themes.light].filter(
    ([name, hex]) => themes.dark.get(name) === hex && !name.startsWith('color-brand-'),
  );
  // The colours the themes share on purpose: logos on their brand colours, the night panel's text
  expect(stillLight.map(([name]) => name).sort()).toEqual([
    'color-night-border',
    'color-on-brand',
    'color-on-night',
    'color-on-night-muted',
  ]);
});
