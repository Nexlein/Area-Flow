// Tests of the logged-in home: the workflows as cards with their Services and switch, a new account's empty page, refusals on the card, and logging out.
import { render, screen, within } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { session } from '../src/shared/session/session.ts';
import { App } from '../src/web/App.tsx';
import { expectAccessible } from './support/axe.ts';
import { about } from './support/builderAbout.ts';
import { json, stubServer } from './support/server.ts';

const MAIL = '019b0000-0000-7000-8000-000000000001';
const TICK = '019b0000-0000-7000-8000-000000000002';

const summary = (id: string, name: string, enabled: boolean) => ({
  id,
  name,
  enabled,
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z',
});
/** A row of the list: a summary, and the node types it links (the test catalogue's Mail and Chat). */
const row = (id: string, name: string, enabled: boolean) => ({
  ...summary(id, name, enabled),
  trigger: 'mail.new_email',
  reactions: ['chat.send'],
});

const document_ = {
  version: 1,
  trigger: { id: 'trigger', type: 'timer.every', params: { minutes: 5 } },
  steps: [{ id: 'node_2', type: 'discord.send_message', params: { message: 'tick' } }],
  condition: null,
};

const workflows = () => [row(MAIL, 'Mail to phone', false), row(TICK, 'Every five minutes', true)];

type Answers = Record<string, (request: Request) => Response | Promise<Response>>;

/** Answers like the server, by method and path, the catalogue included; anything else is a test mistake. */
function server(answers: Answers) {
  const all: Answers = { 'GET /about.json': () => json(200, about), ...answers };
  return stubServer((request) => {
    const url = new URL(request.url);
    const answer = all[`${request.method} ${url.pathname.replace(/^\/api/, '')}`];
    if (!answer) throw new Error(`unexpected ${request.method} ${url.pathname}`);
    return answer(request);
  });
}

function open(path: string, { loggedIn = true } = {}): HTMLElement {
  if (loggedIn) session.start('session-token');
  window.history.replaceState({}, '', path);
  return render(() => <App />).container;
}

test('each workflow is a card with its Services, what it does, its switch, and its name opening its details', async () => {
  server({ 'GET /workflows': () => json(200, workflows()) });
  const container = open('/workflows');

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Your workflows' }),
  ).toBeInTheDocument();
  expect(document.title).toBe('Your workflows · Area-Flow');
  const card = await screen.findByRole('article', { name: 'Mail to phone' });
  expect(within(card).getByRole('switch', { name: 'Mail to phone' })).not.toBeChecked();
  // The balls of its trigger's Service then its REAction's, hidden from screen readers: the sentence says it
  expect(
    [...card.querySelectorAll<SVGElement>('[data-service]')].map((ball) => ball.dataset['service']),
  ).toEqual(['mail', 'chat']);
  // What it does: an arrow for the eye, ", then" for a screen reader
  expect(card).toHaveTextContent(/New email → , then Send a message/);
  expect(within(card).getByText('→', { exact: false })).toHaveAttribute('aria-hidden', 'true');
  expect(within(card).getByText(', then', { exact: false })).toHaveClass('visually-hidden');
  expect(within(card).getByRole('button', { name: 'Details of Mail to phone' })).toHaveAttribute(
    'aria-haspopup',
    'dialog',
  );
  expect(screen.getByRole('switch', { name: 'Every five minutes' })).toBeChecked();
  expect(screen.getByRole('link', { name: 'New workflow' })).toHaveAttribute(
    'href',
    '/workflows/new',
  );
  // The bar marks this page as the current one
  const bar = screen.getByRole('navigation', { name: 'Main' });
  expect(within(bar).getByRole('link', { name: 'Workflows' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expectAccessible(container, { page: true });
});

test('a new account is told it has no workflow yet, and what one is', async () => {
  server({ 'GET /workflows': () => json(200, []) });
  const container = open('/workflows');

  expect(
    await screen.findByRole('heading', { level: 2, name: 'You have no workflow yet.' }),
  ).toBeInTheDocument();
  expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'New workflow' })).toBeInTheDocument();
  await expectAccessible(container, { page: true });
});

test('the switch turns a workflow on, then off, once the server has confirmed each change', async () => {
  const calls: string[] = [];
  server({
    'GET /workflows': () => json(200, workflows()),
    [`POST /workflows/${MAIL}/enable`]: () => {
      calls.push('enable');
      return json(200, { ...summary(MAIL, 'Mail to phone', true), document: document_ });
    },
    [`POST /workflows/${MAIL}/disable`]: () => {
      calls.push('disable');
      return json(200, { ...summary(MAIL, 'Mail to phone', false), document: document_ });
    },
  });
  open('/workflows');
  const toggle = await screen.findByRole('switch', { name: 'Mail to phone' });

  await userEvent.click(toggle);
  await expect.poll(() => toggle).toBeChecked();
  expect(
    within(screen.getByRole('article', { name: 'Mail to phone' })).getByText('On'),
  ).toBeInTheDocument();
  await userEvent.click(toggle);
  await expect.poll(() => toggle).not.toBeChecked();

  expect(calls).toEqual(['enable', 'disable']);
});

test('a workflow the server refuses to turn on stays off, with each faulty place named on its card', async () => {
  server({
    'GET /workflows': () => json(200, workflows()),
    [`POST /workflows/${MAIL}/enable`]: () =>
      json(422, {
        code: 'WORKFLOW_INVALID',
        message: 'The workflow cannot run',
        fields: { 'steps.0.type': 'unknown_node_type', 'steps.1.params.text': 'out_of_range' },
      }),
  });
  const container = open('/workflows');

  await userEvent.click(await screen.findByRole('switch', { name: 'Mail to phone' }));

  const card = screen.getByRole('article', { name: 'Mail to phone' });
  const alert = await within(card).findByRole('alert');
  expect(alert).toHaveTextContent('Mail to phone cannot be turned on:');
  expect(alert).toHaveTextContent('steps.0.type: this node type is no longer offered');
  // A code only a node type knows still gets a sentence
  expect(alert).toHaveTextContent('steps.1.params.text: the value is not accepted');
  expect(screen.getByRole('switch', { name: 'Mail to phone' })).not.toBeChecked();
  await expectAccessible(container, { page: true });
});

test('any other failure is reported and the switch stays where it was', async () => {
  server({
    'GET /workflows': () => json(200, workflows()),
    [`POST /workflows/${TICK}/disable`]: () => json(500, { code: 'INTERNAL', message: 'boom' }),
  });
  open('/workflows');

  await userEvent.click(await screen.findByRole('switch', { name: 'Every five minutes' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The change to Every five minutes was not saved.',
  );
  expect(screen.getByRole('switch', { name: 'Every five minutes' })).toBeChecked();
});

test('a list that cannot load says why, and loads again on retry', async () => {
  let down = true;
  server({
    'GET /workflows': () =>
      down ? Promise.reject(new TypeError('offline')) : json(200, workflows()),
  });
  open('/workflows');

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The server cannot be reached. Check your connection and try again.',
  );
  down = false;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('switch', { name: 'Mail to phone' })).toBeInTheDocument();
});

test('the page is in French, what each workflow does included, when the language is French', async () => {
  localStorage.setItem('area-flow.locale', 'fr');
  server({ 'GET /workflows': () => json(200, workflows()) });
  open('/workflows');

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Vos workflows' }),
  ).toBeInTheDocument();
  const card = await screen.findByRole('article', { name: 'Mail to phone' });
  expect(card).toHaveTextContent(/Nouvel email → , puis Envoyer un message/);
  expect(within(card).getByText('Désactivé')).toBeInTheDocument();
});

test('a long workflow keeps a short card: three balls at most, and its first REAction named', async () => {
  server({
    'GET /workflows': () =>
      json(200, [
        {
          ...summary(MAIL, 'Tell everyone', true),
          trigger: 'mail.new_email',
          // Four REActions on three more Services: chat twice, so it is drawn once
          reactions: ['chat.send', 'notes.add', 'chat.send_card', 'sheet.append'],
        },
      ]),
  });
  open('/workflows');

  const card = await screen.findByRole('article', { name: 'Tell everyone' });
  expect(
    [...card.querySelectorAll<SVGElement>('[data-service]')].map((ball) => ball.dataset['service']),
  ).toEqual(['mail', 'chat']);
  // mail, chat, notes, sheet: the last two counted
  expect(card.querySelector('[data-more]')).toHaveTextContent('+2');
  expect(card).toHaveTextContent(/New email → , then Send a message and 3 more/);
});

test('a list the page cannot draw shows an error and a retry, never an endless wait', async () => {
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  let answer = () => json(200, [summary(MAIL, 'Mail to phone', false)]); // a server older than the client
  server({ 'GET /workflows': () => answer() });
  open('/workflows');

  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Something went wrong');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(consoleError).toHaveBeenCalled();

  answer = () => json(200, workflows());
  await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('article', { name: 'Mail to phone' })).toBeInTheDocument();
  consoleError.mockRestore();
});

test('without the catalogue, the cards still show, each Service by its id and no sentence', async () => {
  server({
    'GET /about.json': () => json(503, { code: 'INTERNAL', message: 'down' }),
    'GET /workflows': () => json(200, workflows()),
  });
  open('/workflows');

  const card = await screen.findByRole('article', { name: 'Mail to phone' });
  expect(
    [...card.querySelectorAll<SVGElement>('[data-service]')].map((ball) => ball.dataset['service']),
  ).toEqual(['mail', 'chat']);
  expect(card).not.toHaveTextContent('→');
  expect(within(card).getByRole('switch', { name: 'Mail to phone' })).toBeInTheDocument();
});

test('someone not logged in who opens the workflows is sent to login', async () => {
  server({});
  open('/workflows', { loggedIn: false });

  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
});

test('logging out revokes the session on the server, then returns to login', async () => {
  const revoke = server({
    'GET /workflows': () => json(200, []),
    'POST /auth/logout': () => new Response(null, { status: 204 }),
  });
  open('/workflows');

  await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  expect(session.isLoggedIn()).toBe(false);
  const logout = revoke.mock.calls
    .map(([request]) => request)
    .find((request) => new URL(request.url).pathname === '/api/auth/logout');
  expect(logout?.method).toBe('POST');
  expect(logout?.headers.get('Authorization')).toBe('Bearer session-token');
});

test.each([
  ['is down', () => Promise.reject(new TypeError('offline'))],
  ['never answers', () => new Promise<Response>(() => undefined)],
])('logging out does not wait for a server that %s', async (_, answer) => {
  server({ 'GET /workflows': () => json(200, []), 'POST /auth/logout': answer });
  open('/workflows');

  await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  expect(session.isLoggedIn()).toBe(false);
});

test('the front page has the same bar once logged in: Workflows in the middle, Log out at its end', () => {
  stubServer(() => json(200, about));
  open('/');

  const nav = screen.getByRole('navigation', { name: 'Main' });
  expect(within(nav).getByRole('link', { name: 'Workflows' })).toHaveAttribute(
    'href',
    '/workflows',
  );
  expect(within(nav).getByRole('button', { name: 'Log out' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();
});
