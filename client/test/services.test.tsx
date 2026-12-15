// Tests of the Services screens: the catalogue, connecting through the provider's consent page and back, and disconnecting.
import { render, screen, waitFor, within } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { leaveTo } from '../src/shared/navigation.ts';
import { readConnection } from '../src/web/screens/serviceConnection.ts';
import { session } from '../src/shared/session/session.ts';
import { App } from '../src/web/App.tsx';
import { expectAccessible } from './support/axe.ts';
import { json, stubServer } from './support/server.ts';

// jsdom cannot leave the page: the test only records where the screen sent the browser
vi.mock('../src/shared/navigation.ts', () => ({ leaveTo: vi.fn() }));
const leftTo = vi.mocked(leaveTo);

const CONSENT_URL = 'https://github.com/login/oauth/authorize?state=abc';

const text = (en: string, fr: string) => ({ en, fr });
const node = (
  id: string,
  label: { en: string; fr: string },
  description: { en: string; fr: string },
) => ({
  id,
  label,
  description,
  params: {},
  outputs: {},
});

const ABOUT = {
  version: 1,
  services: [
    {
      id: 'github',
      name: 'GitHub',
      description: text('Issues of public repositories', 'Les issues des dépôts publics'),
      auth: 'oauth2',
      actions: [
        node(
          'github.new_issue',
          text('New issue', 'Nouvelle issue'),
          text('Someone opens an issue', 'Quelqu’un ouvre une issue'),
        ),
      ],
      reactions: [
        node(
          'github.create_issue',
          text('Create an issue', 'Créer une issue'),
          text('Opens an issue in a repository', 'Ouvre une issue dans un dépôt'),
        ),
      ],
    },
    {
      id: 'timer',
      name: 'Timer',
      description: text('The clock', 'L’horloge'),
      auth: 'none',
      actions: [
        node(
          'timer.every',
          text('Every N minutes', 'Toutes les N minutes'),
          text('Fires on a schedule', 'Se déclenche à heure fixe'),
        ),
      ],
      reactions: [],
    },
  ],
};

const CONNECTED = [
  { service: 'github', scopes: ['public_repo'], connectedAt: '2026-12-01T12:00:00.000Z' },
];

const path = (request: Request): string => new URL(request.url).pathname;

/** The server of these screens: the catalogue, the caller's connections, then whatever `other` answers. */
function serve(
  subscriptions: unknown[] = [],
  other: (request: Request) => Response | Promise<Response> = () =>
    json(500, { code: 'UNKNOWN', message: 'unexpected' }),
) {
  return stubServer((request) => {
    if (request.method === 'GET' && path(request) === '/api/about.json') return json(200, ABOUT);
    if (request.method === 'GET' && path(request) === '/api/subscriptions')
      return json(200, subscriptions);
    return other(request);
  });
}

function open(target: string): HTMLElement {
  session.start('token');
  window.history.replaceState({}, '', target);
  return render(() => <App />).container;
}

/** The card of one Service, found by its heading. */
async function card(name: string): Promise<HTMLElement> {
  const heading = await screen.findByRole('heading', { level: 2, name });
  return heading.closest('article')!;
}

test('the catalogue lists each Service with its Actions, REActions and connection state', async () => {
  serve(CONNECTED);
  const container = open('/services');

  const github = within(await card('GitHub'));
  expect(github.getByText('Issues of public repositories')).toBeInTheDocument();
  expect(github.getByText('New issue')).toBeInTheDocument();
  expect(github.getByText('Someone opens an issue')).toBeInTheDocument();
  expect(github.getByText('Create an issue')).toBeInTheDocument();
  expect(github.getByText(/Connected since/)).toHaveTextContent('December 1, 2026');
  expect(github.getByRole('button', { name: 'Disconnect GitHub' })).toBeInTheDocument();

  const timer = within(await card('Timer'));
  expect(timer.getByText('No account needed')).toBeInTheDocument();
  expect(timer.getByText('None')).toBeInTheDocument();
  expect(timer.queryByRole('button')).not.toBeInTheDocument();
  await expectAccessible(container, { page: true });
});

test('the catalogue follows the language: the Service texts come from about.json in that language', async () => {
  serve();
  open('/services');
  await card('GitHub');

  await userEvent.selectOptions(screen.getByLabelText('Language'), 'fr');

  const github = within(await card('GitHub'));
  expect(github.getByText('Les issues des dépôts publics')).toBeInTheDocument();
  expect(github.getByText('Nouvelle issue')).toBeInTheDocument();
  expect(github.getByText('Pas connecté')).toBeInTheDocument();
  expect(github.getByRole('button', { name: 'Connecter GitHub' })).toBeInTheDocument();
});

test('the Services screen is reachable from the header', async () => {
  stubServer((request) => {
    if (path(request) === '/api/me') return json(200, { id: 'user-42', email: 'ada@example.com' });
    if (path(request) === '/api/about.json') return json(200, ABOUT);
    return json(200, []);
  });
  open('/');

  await userEvent.click(await screen.findByRole('link', { name: 'Services' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Services' })).toBeInTheDocument();
  expect(window.location.pathname).toBe('/services');
});

test('connecting asks the server for the consent page and opens it', async () => {
  const server = serve([], () => json(200, { url: CONSENT_URL }));
  open('/services');

  await userEvent.click(
    within(await card('GitHub')).getByRole('button', { name: 'Connect GitHub' }),
  );

  await waitFor(() => expect(leftTo).toHaveBeenCalledWith(CONSENT_URL));
  const request = server.mock.calls.map((call) => call[0]).find((r) => r.method === 'POST')!;
  expect(path(request)).toBe('/api/services/github/connect');
});

test('back from the provider, a page the browser restored as it was left answers presses again', async () => {
  serve([], () => json(200, { url: CONSENT_URL }));
  open('/services');
  const github = within(await card('GitHub'));
  const connect = github.getByRole('button', { name: 'Connect GitHub' });

  await userEvent.click(connect);
  await waitFor(() => expect(connect).toHaveAttribute('aria-disabled', 'true'));
  window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));

  expect(connect).not.toHaveAttribute('aria-disabled');
});

test('a connection the server cannot start shows an error on the Service, and nothing is opened', async () => {
  leftTo.mockClear();
  serve([], () => Promise.reject(new TypeError('Failed to fetch')));
  const container = open('/services');

  const github = within(await card('GitHub'));
  await userEvent.click(github.getByRole('button', { name: 'Connect GitHub' }));

  expect(await github.findByRole('alert')).toHaveTextContent('The server cannot be reached');
  expect(leftTo).not.toHaveBeenCalled();
  await expectAccessible(container, { page: true });
});

test('disconnecting asks first: cancelling keeps the account and gives focus back', async () => {
  const server = serve(CONNECTED);
  open('/services');
  const github = within(await card('GitHub'));
  const disconnect = github.getByRole('button', { name: 'Disconnect GitHub' });

  await userEvent.click(disconnect);
  expect(github.getByText(/Workflows that use GitHub stop/)).toBeInTheDocument();
  await userEvent.click(github.getByRole('button', { name: 'Cancel' }));

  expect(github.getByRole('button', { name: 'Disconnect GitHub' })).toHaveFocus();
  expect(github.getByText(/Connected since/)).toBeInTheDocument();
  expect(server.mock.calls.some((call) => call[0].method === 'DELETE')).toBe(false);
});

test('confirming the disconnection deletes the account and shows the Service as not connected', async () => {
  const server = serve(CONNECTED, () => new Response(null, { status: 204 }));
  const container = open('/services');
  const github = within(await card('GitHub'));

  await userEvent.click(github.getByRole('button', { name: 'Disconnect GitHub' }));
  await expectAccessible(container, { page: true });
  // The first button gave way to the question: this one, in the question, confirms
  await userEvent.click(github.getByRole('button', { name: 'Disconnect GitHub' }));

  expect(await github.findByText('Not connected')).toBeInTheDocument();
  expect(github.getByRole('button', { name: 'Connect GitHub' })).toHaveFocus();
  const request = server.mock.calls.map((call) => call[0]).find((r) => r.method === 'DELETE')!;
  expect(path(request)).toBe('/api/subscriptions/github');
});

test('an account already disconnected elsewhere is shown as not connected, not as an error', async () => {
  serve(CONNECTED, () => json(404, { code: 'NOT_CONNECTED', message: 'gone' }));
  open('/services');
  const github = within(await card('GitHub'));

  await userEvent.click(github.getByRole('button', { name: 'Disconnect GitHub' }));
  // The first button gave way to the question: this one, in the question, confirms
  await userEvent.click(github.getByRole('button', { name: 'Disconnect GitHub' }));

  expect(await github.findByText('Not connected')).toBeInTheDocument();
  expect(github.queryByRole('alert')).not.toBeInTheDocument();
});

test('cancelling once the server is asked changes nothing: its answer decides', async () => {
  const answer = Promise.withResolvers<Response>();
  serve(CONNECTED, () => answer.promise);
  open('/services');
  const github = within(await card('GitHub'));

  await userEvent.click(github.getByRole('button', { name: 'Disconnect GitHub' }));
  // The first button gave way to the question: this one, in the question, confirms
  await userEvent.click(github.getByRole('button', { name: 'Disconnect GitHub' }));
  await userEvent.click(github.getByRole('button', { name: 'Cancel' }));
  expect(github.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  answer.resolve(new Response(null, { status: 204 }));

  expect(await github.findByText('Not connected')).toBeInTheDocument();
});

test('a refused disconnection keeps the account and says why', async () => {
  serve(CONNECTED, () => json(500, { code: 'UNKNOWN', message: 'boom' }));
  open('/services');
  const github = within(await card('GitHub'));

  await userEvent.click(github.getByRole('button', { name: 'Disconnect GitHub' }));
  // The first button gave way to the question: this one, in the question, confirms
  await userEvent.click(github.getByRole('button', { name: 'Disconnect GitHub' }));

  expect(await github.findByRole('alert')).toHaveTextContent('Something went wrong on our side');
  expect(github.getByText(/Connected since/)).toBeInTheDocument();
});

test('the provider sends the user back: the code is posted once and the Services screen says it worked', async () => {
  const server = serve(CONNECTED, () => new Response(null, { status: 204 }));
  const container = open('/services/github/callback?state=abc&code=xyz');

  const message = await screen.findByText('GitHub is connected.');
  expect(window.location.pathname).toBe('/services');
  // Read first: focus is on the outcome, not left on the page
  expect(document.activeElement).toContainElement(message);
  // Shown once: the history entry no longer holds it, so a reload does not repeat it
  expect(readConnection(window.history.state)).toBeNull();
  // The state and code are used up: they leave the address, so Back or a reload never posts them again
  expect(window.location.search).toBe('');
  const posts = server.mock.calls.map((call) => call[0]).filter((r) => r.method === 'POST');
  expect(posts).toHaveLength(1);
  expect(path(posts[0]!)).toBe('/api/services/github/callback');
  expect(await posts[0]!.json()).toEqual({ state: 'abc', code: 'xyz' });
  await expectAccessible(container, { page: true });
});

test('a consent the user refused at the provider is posted, then shown as cancelled', async () => {
  const server = serve([], () => json(400, { code: 'ACCESS_DENIED', message: 'denied' }));
  const container = open('/services/github/callback?state=abc&error=access_denied');

  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('You cancelled the connection to GitHub');
  expect(window.location.pathname).toBe('/services');
  const post = server.mock.calls.map((call) => call[0]).find((r) => r.method === 'POST')!;
  expect(await post.json()).toEqual({ state: 'abc', error: 'access_denied' });
  await expectAccessible(container, { page: true });
});

test('an expired or reused connection link says to connect again', async () => {
  serve([], () => json(400, { code: 'STATE_INVALID', message: 'state' }));
  open('/services/github/callback?state=old&code=xyz');

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'This connection link expired or was already used',
  );
});

test('a provider that refuses the code is shown as a failed connection', async () => {
  serve([], () => json(502, { code: 'CONNECTION_FAILED', message: 'provider' }));
  open('/services/github/callback?state=abc&code=xyz');

  expect(await screen.findByRole('alert')).toHaveTextContent('GitHub refused the connection');
});

test('a return address without a state is refused without calling the server', async () => {
  const server = serve();
  open('/services/github/callback?code=xyz');

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'This connection link expired or was already used',
  );
  expect(server.mock.calls.some((call) => call[0].method === 'POST')).toBe(false);
});

test('an outcome is only shown when the callback screen sent it, never from the address', async () => {
  serve();
  open('/services?connected=github');

  await card('GitHub');
  expect(screen.queryByText('GitHub is connected.')).not.toBeInTheDocument();
});

test('a callback address naming no Service of the catalogue shows no outcome, so its text never reaches the screen', async () => {
  serve();
  open('/services/call_0800_123_now/callback');

  await card('GitHub');
  expect(window.location.pathname).toBe('/services');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.queryByText(/call_0800_123_now/)).not.toBeInTheDocument();
});
