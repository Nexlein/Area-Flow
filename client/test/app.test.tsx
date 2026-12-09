// Tests of the two entry points' root components: each renders its own page, with a named main heading.
import { render, screen } from '@solidjs/testing-library';
import { expect, test } from 'vitest';
import { App as MobileApp } from '../src/mobile/App.tsx';
import { App as WebApp } from '../src/web/App.tsx';

test('the web client opens on the login screen for a visitor, in the browser language', async () => {
  render(() => <WebApp />);

  // The guard's redirect lands a moment after the first render
  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeTruthy();
  expect(document.documentElement).toHaveAttribute('lang', 'en');
});

test('the Android client renders its heading and the monitoring pitch', () => {
  render(() => <MobileApp />);

  expect(screen.getByRole('heading', { level: 1, name: 'Area-Flow' })).toBeTruthy();
  expect(screen.getByText(/follow your workflows/i)).toBeTruthy();
});
