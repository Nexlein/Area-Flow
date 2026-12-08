// Tests of the two entry points' root components: each renders its own page, with a named main heading.
import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, expect, test } from 'vitest';
import { App as MobileApp } from '../src/mobile/App.tsx';
import { App as WebApp } from '../src/web/App.tsx';

afterEach(cleanup);

test('the web client renders its heading and the builder pitch', () => {
  render(() => <WebApp />);

  expect(screen.getByRole('heading', { level: 1, name: 'Area-Flow' })).toBeTruthy();
  expect(screen.getByText(/build workflows/i)).toBeTruthy();
});

test('the Android client renders its heading and the monitoring pitch', () => {
  render(() => <MobileApp />);

  expect(screen.getByRole('heading', { level: 1, name: 'Area-Flow' })).toBeTruthy();
  expect(screen.getByText(/follow your workflows/i)).toBeTruthy();
});
