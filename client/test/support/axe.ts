// Automated accessibility check of the client tests: runs axe-core's WCAG 2.2 A and AA rules on rendered markup.
import axe from 'axe-core';
import { expect } from 'vitest';

const WCAG_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * Fails with one line per violation: rule, what it means, and the offending elements.
 * `page` adds axe's best practices that only make sense on a whole screen (one main landmark, one h1, content in landmarks).
 * Colour contrast is off: jsdom has no layout to measure it, so `theme.test.ts` checks the colour tokens instead.
 */
export async function expectAccessible(container: Element, { page = false } = {}): Promise<void> {
  const results = await axe.run(container, {
    runOnly: { type: 'tag', values: page ? [...WCAG_AA, 'best-practice'] : WCAG_AA },
    rules: { 'color-contrast': { enabled: false } },
  });
  const violations = results.violations.map(
    (violation) =>
      `${violation.id}: ${violation.help} (${violation.nodes.map((node) => node.target.join(' ')).join(', ')})`,
  );
  expect(violations).toEqual([]);
}
