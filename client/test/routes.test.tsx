// Tests of the web client's routing: the guard keeps a logged-out user off protected screens, and the example screen shows the shared states.
import { screen, waitFor } from '@solidjs/testing-library';
import { render } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { session } from '../src/shared/session/session.ts';
import { App } from '../src/web/App.tsx';
import { expectAccessible } from './support/axe.ts';
import { json, stubServer } from './support/server.ts';

const ME = { id: 'user-42', email: 'ada@example.com' };

function open(path: string): void {
  window.history.replaceState({}, '', path);
}

test('a logged-out user sent to a protected screen lands on login, and no call is made', async () => {
  const server = stubServer(() => json(200, ME));
  open('/');

  render(() => <App />);

  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  expect(window.location.pathname).toBe('/login');
  expect(server).not.toHaveBeenCalled();
});

test('the guard covers every screen under it, not only the home page', async () => {
  stubServer(() => json(200, ME));
  open('/components');

  render(() => <App />);

  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
});

test('a logged-in user reaches the example screen, which waits then shows the server data', async () => {
  const server = Promise.withResolvers<Response>();
  stubServer(() => server.promise);
  session.start('token');
  open('/');

  render(() => <App />);

  expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
  server.resolve(json(200, ME));
  expect(await screen.findByText('Signed in as ada@example.com')).toBeInTheDocument();
});

test('the example screen passes the page-level accessibility check', async () => {
  stubServer(() => json(200, ME));
  session.start('token');
  open('/');

  const { container } = render(() => <App />);

  await screen.findByText('Signed in as ada@example.com');
  await expectAccessible(container, { page: true });
});

test('a server failure shows the translated error, and Try again loads the data', async () => {
  let failing = true;
  stubServer(() => (failing ? json(500, { code: 'INTERNAL', message: 'boom' }) : json(200, ME)));
  session.start('token');
  open('/');
  render(() => <App />);

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Something went wrong on our side. Try again in a moment.',
  );
  // The developer message never reaches the user
  expect(screen.queryByText('boom')).not.toBeInTheDocument();

  failing = false;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Signed in as ada@example.com')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('a lost network is worded for the user, in the chosen language', async () => {
  stubServer(() => Promise.reject(new TypeError('Failed to fetch')));
  session.start('token');
  open('/');
  render(() => <App />);

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The server cannot be reached. Check your connection and try again.',
  );
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'fr');
  expect(await screen.findByRole('alert')).toHaveTextContent('Le serveur est injoignable.');
});

test('a session the server refuses sends the user back to login', async () => {
  stubServer(() =>
    json(401, { code: 'UNAUTHENTICATED', message: 'A valid bearer session is required' }),
  );
  session.start('expired');
  open('/');

  render(() => <App />);

  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  expect(session.isLoggedIn()).toBe(false);
});

test('logging out returns to login and the protected screens are closed again', async () => {
  stubServer(() => json(200, ME));
  session.start('token');
  open('/');
  render(() => <App />);
  await screen.findByText('Signed in as ada@example.com');

  await userEvent.click(screen.getByRole('button', { name: 'Log out' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  expect(localStorage.getItem('area-flow.session')).toBeNull();
});

test('an unknown address ends on the not-found screen', async () => {
  session.start('token');
  open('/nowhere');

  render(() => <App />);

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
  ).toBeInTheDocument();
});

test('a route change moves focus to the new screen', async () => {
  stubServer(() => json(200, ME));
  session.start('token');
  open('/');
  render(() => <App />);
  await screen.findByText('Signed in as ada@example.com');

  await userEvent.click(screen.getByRole('button', { name: 'Log out' }));

  await waitFor(() => expect(screen.getByRole('main')).toHaveFocus());
});
