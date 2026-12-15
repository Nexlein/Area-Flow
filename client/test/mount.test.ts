// Tests of the shared mount helper: it returns the root element, and fails loudly when the page has none.
import { afterEach, expect, test } from 'vitest';
import { mount } from '../src/shared/mount.ts';

afterEach(() => document.body.replaceChildren());

test('returns the element with the given id', () => {
  const root = document.createElement('div');
  root.id = 'root';
  document.body.append(root);

  expect(mount()).toBe(root);
});

test('throws when the page has no such element', () => {
  expect(() => mount('missing')).toThrow('No #missing element');
});
