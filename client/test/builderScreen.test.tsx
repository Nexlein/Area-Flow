// Tests of the builder screen: it sits behind the guard and loads the catalogue before it shows the builder.
import { render, screen } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { session } from '../src/shared/session/session.ts';
import { App } from '../src/web/App.tsx';
import { about } from './support/builderAbout.ts';
import { expectAccessible } from './support/axe.ts';
import { json, stubServer } from './support/server.ts';

function open(path: string): void {
  window.history.replaceState({}, '', path);
}

test('a logged-out user is sent to login, and the catalogue is not requested', async () => {
  const server = stubServer(() => json(200, about));
  open('/workflows/new');

  render(() => <App />);

  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  expect(server).not.toHaveBeenCalled();
});

test('a logged-in user waits for the catalogue, then builds on the new workflow', async () => {
  const answer = Promise.withResolvers<Response>();
  const server = stubServer(() => answer.promise);
  session.start('token');
  open('/workflows/new');

  const { container } = render(() => <App />);

  expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
  answer.resolve(json(200, about));
  expect(
    await screen.findByRole('heading', { level: 1, name: 'New workflow' }),
  ).toBeInTheDocument();
  expect(new URL(server.mock.calls[0]![0].url).pathname).toBe('/api/about.json');
  // The stack shows the trigger as a card waiting for its Service; the choice is on the card's own page
  expect(screen.getByRole('link', { name: /Choose a Service/ })).toBeInTheDocument();
  await expectAccessible(container, { page: true });
});

test('a card opens its block’s page under the builder’s address, and the draft stays when going back', async () => {
  stubServer(() => json(200, about));
  session.start('token');
  open('/workflows/new');
  render(() => <App />);

  await userEvent.click(await screen.findByRole('link', { name: /Choose a Service/ }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Trigger' })).toBeInTheDocument();
  expect(window.location.pathname).toBe('/workflows/new/trigger');
  await userEvent.click(screen.getByRole('button', { name: 'Mail' }));
  await userEvent.click(screen.getByRole('link', { name: 'Back to the workflow' }));

  expect(
    await screen.findByRole('heading', { level: 1, name: 'New workflow' }),
  ).toBeInTheDocument();
  expect(window.location.pathname).toBe('/workflows/new');
  expect(screen.getByRole('link', { name: /Mail/ })).toBeInTheDocument();
});

test('the address of a block that does not exist returns to the stack', async () => {
  stubServer(() => json(200, about));
  session.start('token');
  open('/workflows/new/node_9');

  render(() => <App />);

  expect(
    await screen.findByRole('heading', { level: 1, name: 'New workflow' }),
  ).toBeInTheDocument();
  expect(window.location.pathname).toBe('/workflows/new');
});

test('a catalogue that cannot be loaded shows the error and a retry, not the builder', async () => {
  stubServer(() => json(500, { code: 'INTERNAL', message: 'down' }));
  session.start('token');
  open('/workflows/new');

  render(() => <App />);

  expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { level: 1, name: 'New workflow' })).not.toBeInTheDocument();
});
