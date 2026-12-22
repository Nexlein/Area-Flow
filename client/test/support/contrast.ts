// Colour contrast of the theme tests: reads the hex colour tokens of a stylesheet and measures pairs with the WCAG 2.2 formula.
import { readFileSync } from 'node:fs';

// WCAG 1.4.3: text needs 4.5:1. WCAG 1.4.11: control borders, focus rings and switch tracks need 3:1.
export const TEXT = 4.5;
export const NON_TEXT = 3;

const DARK_BLOCK = ":root[data-theme='dark']";

function hexTokens(css: string): [string, string][] {
  return [...css.matchAll(/--(color-[\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map(([, name, hex]) => [
    name ?? '',
    hex ?? '',
  ]);
}

/**
 * Every `--color-*: #rrggbb;` of a stylesheet, by name without the leading dashes, in one theme. The dark theme is
 * the light one with the dark block's values over it, as the browser applies them.
 */
export function readColourTokens(
  path: string,
  theme: 'light' | 'dark' = 'light',
): ReadonlyMap<string, string> {
  const css = readFileSync(path, 'utf8');
  const split = css.indexOf(DARK_BLOCK);
  const light = split === -1 ? css : css.slice(0, split);
  const tokens = new Map(hexTokens(light));
  if (theme === 'dark') {
    if (split === -1) throw new Error(`No ${DARK_BLOCK} block in ${path}`);
    for (const [name, hex] of hexTokens(css.slice(split))) tokens.set(name, hex);
  }
  return tokens;
}

/** Relative luminance, WCAG 2.2 definition. */
function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
    (a, b) => b - a,
  ) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}
