// Tests of the theme: the system's setting until the person chooses, the choice remembered on this device, and the button's state.
import { render, screen, within } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { App } from '../src/web/App.tsx';
import { expectAccessible } from './support/axe.ts';
import { about } from './support/builderAbout.ts';
import { json, stubServer } from './support/server.ts';

/** A system whose colour preference is dark or light, and that can switch it while the page is open. */
function systemPrefers(dark: boolean): (matches: boolean) => void {
  const listeners = new Set<(event: { matches: boolean }) => void>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('dark') && dark,
    addEventListener: (_: string, listener: (event: { matches: boolean }) => void) =>
      listeners.add(listener),
    removeEventListener: (_: string, listener: (event: { matches: boolean }) => void) =>
      listeners.delete(listener),
  }));
  return (matches) => {
    for (const listener of listeners) listener({ matches });
  };
}

function openHome(): ReturnType<typeof render> {
  stubServer(() => json(200, about));
  window.history.replaceState({}, '', '/');
  return render(() => <App />);
}

function themeButton(): HTMLElement {
  return within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', {
    name: 'Dark theme',
  });
}

test('with no choice made, the page follows the system, also when it changes', () => {
  const systemTurns = systemPrefers(true);
  openHome();

  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  expect(themeButton()).toHaveAttribute('aria-pressed', 'true');

  systemTurns(false);
  expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  expect(themeButton()).toHaveAttribute('aria-pressed', 'false');
});

test('pressing the button switches the theme, remembers it, and the system no longer decides', async () => {
  const systemTurns = systemPrefers(false);
  const { container, unmount } = openHome();
  expect(document.documentElement).toHaveAttribute('data-theme', 'light');

  await userEvent.click(themeButton());
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  expect(themeButton()).toHaveAttribute('aria-pressed', 'true');
  expect(localStorage.getItem('area-flow.theme')).toBe('dark');
  await expectAccessible(container, { page: true });

  // A choice made stays made: the system going light later changes nothing
  systemTurns(false);
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');

  // And it comes back on the next visit
  unmount();
  openHome();
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');

  await userEvent.click(themeButton());
  expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  expect(localStorage.getItem('area-flow.theme')).toBe('light');
});

test('a stored choice wins over the system, and an unknown stored value is ignored', () => {
  systemPrefers(true);
  localStorage.setItem('area-flow.theme', 'light');
  const { unmount } = openHome();
  expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  unmount();

  localStorage.setItem('area-flow.theme', 'sepia');
  openHome();
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
});

test('without matchMedia, the page is light and the button still works', async () => {
  vi.stubGlobal('matchMedia', undefined);
  openHome();
  expect(document.documentElement).toHaveAttribute('data-theme', 'light');

  await userEvent.click(themeButton());
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
});
