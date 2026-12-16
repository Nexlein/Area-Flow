// Tests of the colour tokens: each colour meets WCAG AA contrast on the backgrounds it is used on, which jsdom cannot measure on screen.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const theme = readFileSync(join(import.meta.dirname, '../src/shared/ui/theme.css'), 'utf8');
const tokens = new Map(
  [...theme.matchAll(/--(color-[\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map(([, name, hex]) => [
    name,
    hex,
  ]),
);

/** Relative luminance, WCAG 2.2 definition. */
function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
    (a, b) => b - a,
  ) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}

function token(name: string): string {
  const hex = tokens.get(name);
  if (!hex) throw new Error(`No --${name} token in theme.css`);
  return hex;
}

// WCAG 1.4.3: text needs 4.5:1. WCAG 1.4.11: control borders, focus rings and switch tracks need 3:1.
const TEXT = 4.5;
const NON_TEXT = 3;

const pairs: [foreground: string, background: string, minimum: number][] = [
  ['color-text', 'color-bg', TEXT],
  ['color-text', 'color-surface', TEXT],
  ['color-text-muted', 'color-bg', TEXT],
  ['color-text-muted', 'color-surface', TEXT],
  ['color-primary', 'color-bg', TEXT],
  ['color-primary', 'color-surface', TEXT],
  ['color-primary', 'color-primary-surface', TEXT],
  // Hovered links
  ['color-primary-hover', 'color-bg', TEXT],
  ['color-primary-hover', 'color-surface', TEXT],
  ['color-on-primary', 'color-primary', TEXT],
  ['color-on-primary', 'color-primary-hover', TEXT],
  ['color-danger', 'color-bg', TEXT],
  ['color-danger', 'color-surface', TEXT],
  ['color-on-danger', 'color-danger', TEXT],
  ['color-on-danger', 'color-danger-hover', TEXT],
  ['color-text', 'color-info-surface', TEXT],
  ['color-text', 'color-success-surface', TEXT],
  ['color-text', 'color-warning-surface', TEXT],
  ['color-text', 'color-danger-surface', TEXT],
  ['color-on-brand', 'color-brand-timer', TEXT],
  ['color-on-brand', 'color-brand-github', TEXT],
  ['color-on-brand', 'color-brand-discord', TEXT],
  ['color-on-brand', 'color-brand-ntfy', TEXT],
  ['color-info', 'color-info-surface', NON_TEXT],
  ['color-success', 'color-success-surface', NON_TEXT],
  ['color-warning', 'color-warning-surface', NON_TEXT],
  ['color-danger', 'color-danger-surface', NON_TEXT],
  ['color-border-strong', 'color-bg', NON_TEXT],
  ['color-border-strong', 'color-surface', NON_TEXT],
  ['color-focus', 'color-bg', NON_TEXT],
  ['color-focus', 'color-surface', NON_TEXT],
];

describe('contrast formula', () => {
  test('matches published reference ratios', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    // WebAIM's reference: #767676 is the lightest grey with 4.5:1 on white
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    expect(contrast('#ffffff', '#767676')).toBeCloseTo(4.54, 2);
  });
});

test.each(pairs)('--%s on --%s reaches %d:1', (foreground, background, minimum) => {
  expect(contrast(token(foreground), token(background))).toBeGreaterThanOrEqual(minimum);
});
