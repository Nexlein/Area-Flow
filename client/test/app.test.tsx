// Tests of the two entry points' root components: each renders its own page, with a named main heading.
import { render, screen } from '@solidjs/testing-library';
import { expect, test } from 'vitest';
import { App as MobileApp } from '../src/mobile/App.tsx';
import { App as WebApp } from '../src/web/App.tsx';

test('while the screens are rebuilt, any address of the web client opens the design system, in the browser language', async () => {
  window.history.replaceState({}, '', '/services');
  render(() => <WebApp />);

  // The redirect lands a moment after the first render
  expect(await screen.findByRole('heading', { level: 1, name: 'Design system' })).toBeTruthy();
  expect(window.location.pathname).toBe('/design-system');
  expect(document.documentElement).toHaveAttribute('lang', 'en');
});

test('the Android client renders its heading and the monitoring pitch', () => {
  render(() => <MobileApp />);

  expect(screen.getByRole('heading', { level: 1, name: 'Area-Flow' })).toBeTruthy();
  expect(screen.getByText(/follow your workflows/i)).toBeTruthy();
});
