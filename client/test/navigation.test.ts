// Tests of leaveTo: the browser only leaves the app for an https address, never for a script or a plain http page.
import { expect, test } from 'vitest';
import { leaveTo } from '../src/shared/navigation.ts';

test('an address that is not https is refused before the browser goes there', () => {
  expect(() => leaveTo('javascript:alert(1)')).toThrow(/https/);
  expect(() => leaveTo('http://github.com/login/oauth/authorize')).toThrow(/https/);
  expect(() => leaveTo('not a url')).toThrow();
});
