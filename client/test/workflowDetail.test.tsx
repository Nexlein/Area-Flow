// Tests of a workflow's details: opened from its card, its Services, state and Edit, its run history page by page, and every way out.
import { render, screen, within } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { session } from '../src/shared/session/session.ts';
import { App } from '../src/web/App.tsx';
import { ago } from '../src/web/screens/WorkflowDetail.tsx';
import { expectAccessible } from './support/axe.ts';
import { about } from './support/builderAbout.ts';
import { json, stubServer } from './support/server.ts';

const MAIL = '019b0000-0000-7000-8000-000000000001';
const RUN_1 = '019b0000-0000-7000-8000-0000000000a1';
const RUN_2 = '019b0000-0000-7000-8000-0000000000a2';
const RUN_3 = '019b0000-0000-7000-8000-0000000000a3';

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const row = {
  id: MAIL,
  name: 'Mail to phone',
  enabled: true,
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z',
  trigger: 'mail.new_email',
  reactions: ['chat.send'],
};

const run = (id: string, status: 'succeeded' | 'failed', minutes: number) => ({
  id,
  workflowId: MAIL,
  status,
  failure:
    status === 'failed'
      ? { code: 'not_connected', node: 'node_2', message: 'Chat is not connected' }
      : null,
  startedAt: minutesAgo(minutes),
  finishedAt: minutesAgo(minutes),
});

type Answers = Record<string, (request: Request) => Response | Promise<Response>>;

/** Answers like the server, by method and path (the query left out); anything else is a test mistake. */
function server(answers: Answers) {
  const all: Answers = {
    'GET /about.json': () => json(200, about),
    'GET /workflows': () => json(200, [row]),
    ...answers,
  };
  return stubServer((request) => {
    const url = new URL(request.url);
    const answer = all[`${request.method} ${url.pathname.replace(/^\/api/, '')}`];
    if (!answer) throw new Error(`unexpected ${request.method} ${url.pathname}`);
    return answer(request);
  });
}

async function openDetails(button = 'Details of Mail to phone'): Promise<HTMLElement> {
  session.start('session-token');
  window.history.replaceState({}, '', '/workflows');
  const { container } = render(() => <App />);
  await userEvent.click(await screen.findByRole('button', { name: button }));
  await screen.findByRole('dialog', { name: 'Mail to phone' });
  return container;
}

test('a card opens its details: the Services used, on or off, Edit, and the runs, newest first', async () => {
  server({
    [`GET /workflows/${MAIL}/runs`]: () =>
      json(200, { runs: [run(RUN_1, 'succeeded', 4), run(RUN_2, 'failed', 60 * 24)], next: null }),
  });
  const container = await openDetails();

  const dialog = screen.getByRole('dialog', { name: 'Mail to phone' });
  expect(window.location.pathname).toBe('/workflows'); // no address of its own
  expect(within(dialog).getByText('Created on December 10, 2026')).toBeInTheDocument();
  // Each logo read as its Service's name, under "Services used"
  const used = within(dialog).getByRole('list', { name: 'Services used' });
  expect(
    within(used)
      .getAllByRole('img')
      .map((logo) => logo.getAttribute('aria-label')),
  ).toEqual(['Mail', 'Chat']);
  expect(within(dialog).getByText('On')).toBeInTheDocument();
  expect(within(dialog).getByRole('link', { name: 'Edit' })).toHaveAttribute(
    'href',
    `/workflows/${MAIL}/edit`,
  );

  const history = within(dialog).getByRole('region', { name: 'History' });
  const events = await within(history).findAllByRole('listitem');
  expect(events.map((event) => event.textContent)).toEqual([
    'Succeeded4 minutes ago',
    'FailedThe account on a Service is not connected: connect it again.yesterday',
    expect.stringMatching(/^Workflow created/),
  ]);
  expect(
    within(history).queryByRole('button', { name: 'Show older runs' }),
  ).not.toBeInTheDocument();
  await expectAccessible(container, { page: true });
});

test('older runs come a page at a time, and the creation only once they are all there', async () => {
  const pages: (string | null)[] = [];
  server({
    [`GET /workflows/${MAIL}/runs`]: (request) => {
      const before = new URL(request.url).searchParams.get('before');
      pages.push(before);
      return before === null
        ? json(200, { runs: [run(RUN_1, 'succeeded', 4), run(RUN_2, 'succeeded', 5)], next: RUN_2 })
        : json(200, { runs: [run(RUN_3, 'failed', 90)], next: null });
    },
  });
  await openDetails();

  const history = screen.getByRole('region', { name: 'History' });
  await within(history).findByText('4 minutes ago');
  expect(within(history).queryByText('Workflow created')).not.toBeInTheDocument();

  await userEvent.click(within(history).getByRole('button', { name: 'Show older runs' }));

  expect(await within(history).findByText('Workflow created')).toBeInTheDocument();
  expect(within(history).getAllByText(/^(Succeeded|Failed)$/)).toHaveLength(3);
  expect(
    within(history).queryByRole('button', { name: 'Show older runs' }),
  ).not.toBeInTheDocument();
  expect(pages).toEqual([null, RUN_2]);
});

test('a workflow that never ran says so, above its creation', async () => {
  server({ [`GET /workflows/${MAIL}/runs`]: () => json(200, { runs: [], next: null }) });
  await openDetails();

  const history = screen.getByRole('region', { name: 'History' });
  expect(await within(history).findByText('This workflow has not run yet.')).toBeInTheDocument();
  expect(within(history).getByText('Workflow created')).toBeInTheDocument();
});

test.each([
  ['Close', async () => userEvent.click(screen.getByRole('button', { name: 'Close' }))],
  ['Back', () => Promise.resolve(window.history.back())],
  [
    'Escape',
    () => {
      // What the browser sends a modal dialog on Escape
      screen.getByRole('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
      return Promise.resolve();
    },
  ],
])('%s closes the details and leaves the list where it was', async (_, leave) => {
  server({ [`GET /workflows/${MAIL}/runs`]: () => json(200, { runs: [], next: null }) });
  await openDetails();

  await leave();

  await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
  expect(window.location.pathname).toBe('/workflows');
  expect(screen.getByRole('article', { name: 'Mail to phone' })).toBeInTheDocument();
});

test('the details are in French when the language is French', async () => {
  localStorage.setItem('area-flow.locale', 'fr');
  server({
    [`GET /workflows/${MAIL}/runs`]: () =>
      json(200, { runs: [run(RUN_1, 'succeeded', 60 * 24 * 8)], next: null }),
  });
  await openDetails('Détails de Mail to phone');

  const dialog = screen.getByRole('dialog', { name: 'Mail to phone' });
  expect(within(dialog).getByText('Créé le 10 décembre 2026')).toBeInTheDocument();
  expect(within(dialog).getByRole('link', { name: 'Modifier' })).toBeInTheDocument();
  expect(await within(dialog).findByText('la semaine dernière')).toBeInTheDocument();
});

test('a time is said in the largest unit that fits', () => {
  const now = Date.parse('2026-12-22T12:00:00.000Z');
  expect(ago('2026-12-22T11:59:40.000Z', 'en', now)).toBe('now');
  expect(ago('2026-12-22T11:56:00.000Z', 'en', now)).toBe('4 minutes ago');
  expect(ago('2026-12-21T12:00:00.000Z', 'en', now)).toBe('yesterday');
  expect(ago('2026-12-10T12:00:00.000Z', 'fr', now)).toBe('il y a 2 semaines');
});
