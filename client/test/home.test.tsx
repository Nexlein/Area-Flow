// Tests of the front page: it opens without an account, says what Area-Flow does, leads to sign-up and log-in, and rolls the server's Services behind.
import { render, screen, within } from '@solidjs/testing-library';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from '../src/web/App.tsx';
import { expectAccessible } from './support/axe.ts';
import { about } from './support/builderAbout.ts';
import { json, stubServer } from './support/server.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

function openHome(): ReturnType<typeof render> {
  window.history.replaceState({}, '', '/');
  return render(() => <App />);
}

/** The balls the background draws, by Service id. */
function balls(container: HTMLElement): (string | undefined)[] {
  return [...container.querySelectorAll<SVGElement>('[data-service]')].map(
    (ball) => ball.dataset['service'],
  );
}

test('the front page shows the pitch on the sky, with links to sign up and log in, and passes the page-level check', async () => {
  stubServer(() => json(200, about));
  const { container } = openHome();

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Let your apps do the busywork' }),
  ).toBeInTheDocument();
  expect(document.title).toBe('Area-Flow');
  // Links, not buttons: they lead to another page, so they can open in a new tab
  const main = screen.getByRole('main');
  expect(within(main).getByRole('link', { name: 'Get started' })).toHaveAttribute(
    'href',
    '/register',
  );
  const nav = screen.getByRole('navigation', { name: 'Main' });
  expect(within(nav).getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
  expect(screen.getByRole('banner')).toContainElement(nav);
  expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  await expectAccessible(container, { page: true });
});

test('the Services of about.json take turns on both tracks, hidden from screen readers', async () => {
  const server = stubServer(() => json(200, about));
  const { container } = openHome();

  // Five balls a track (a 20 s lap, one every 4 s), alternating Services on each
  await vi.waitFor(() => expect(balls(container)).toHaveLength(10));
  expect(new URL(server.mock.calls[0]![0].url).pathname).toBe('/api/about.json');
  expect(balls(container)).toEqual([
    ...['mail', 'chat', 'mail', 'chat', 'mail'],
    ...['chat', 'mail', 'chat', 'mail', 'chat'],
  ]);
  expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
});

test('a ball enters every 2 seconds, on one track or the other, and the stream never ends', async () => {
  stubServer(() => json(200, about));
  const { container } = openHome();

  await vi.waitFor(() => expect(balls(container)).toHaveLength(10));
  const motions = [...container.querySelectorAll('animateMotion')];
  expect(motions.every((motion) => motion.getAttribute('repeatCount') === 'indefinite')).toBe(true);
  // Each ball starts that many seconds into its 20 s lap: together, one every 2 s with no gap, even when the loop restarts
  const starts = motions.map((motion) => -parseFloat(motion.getAttribute('begin') ?? ''));
  expect(starts.sort((a, b) => a - b)).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18]);
});

test('a Service with a known mark wears its logo, any other its first letter', async () => {
  const github = { ...about.services[0]!, id: 'github', name: 'GitHub' };
  stubServer(() => json(200, { ...about, services: [github, about.services[1]!] }));
  const { container } = openHome();

  await vi.waitFor(() => expect(balls(container)).toHaveLength(10));
  const first = (id: string) => container.querySelector(`[data-service="${id}"]`)!;
  expect(first('github').querySelector('path')).toHaveAttribute('data-paint', 'fill');
  expect(first('github').querySelector('text')).toBeNull();
  expect(first('chat').querySelector('path')).toBeNull();
  expect(first('chat')).toHaveTextContent('C');
});

test('if the catalogue cannot be read, the sky stays empty and the page still works', async () => {
  stubServer(() => {
    throw new TypeError('Network down');
  });
  const { container } = openHome();

  expect(
    await within(screen.getByRole('main')).findByRole('link', { name: 'Get started' }),
  ).toBeInTheDocument();
  await vi.waitFor(() => expect(container.querySelector('svg path')).not.toBeNull());
  expect(balls(container)).toEqual([]);
});

test('under "reduce motion", the balls rest on the tracks instead of rolling', async () => {
  stubServer(() => json(200, about));
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
  const { container } = openHome();

  await vi.waitFor(() => expect(balls(container)).toHaveLength(10));
  expect(container.querySelectorAll('[repeatCount="indefinite"]')).toHaveLength(0);
});
