// Tests of editing a stored workflow: the list opens it in the builder with every block filled, and Save replaces that same one.
import { render, screen } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { session } from '../src/shared/session/session.ts';
import { App } from '../src/web/App.tsx';
import { expectAccessible } from './support/axe.ts';
import { about } from './support/builderAbout.ts';
import { json, stubServer } from './support/server.ts';

const ID = '019b0000-0000-7000-8000-000000000001';

const stored = {
  id: ID,
  name: 'Mail to chat',
  enabled: false,
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z',
  document: {
    version: 1,
    trigger: { id: 'trigger', type: 'mail.new_email', params: {} },
    steps: [{ id: 'node_2', type: 'chat.send', params: { message: 'hello there' } }],
    condition: null,
  },
};

test('a stored workflow opens with its blocks and values, and Save replaces it', async () => {
  const server = stubServer((request) => {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/about.json') return json(200, about);
    if (pathname === '/api/workflows') return json(200, [stored]);
    return json(200, stored);
  });
  session.start('token');
  window.history.replaceState({}, '', '/workflows');
  const { container } = render(() => <App />);

  await userEvent.click(await screen.findByRole('link', { name: 'Open Mail to chat' }));

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Edit workflow' }),
  ).toBeInTheDocument();
  expect(window.location.pathname).toBe(`/workflows/${ID}/edit`);
  expect(screen.getByRole('textbox', { name: /Workflow name/ })).toHaveValue('Mail to chat');
  expect(screen.getByText('hello there')).toBeInTheDocument();
  await expectAccessible(container, { page: true });

  await userEvent.click(screen.getByRole('button', { name: /Save/ }));
  expect(await screen.findByText('Workflow saved.')).toBeInTheDocument();
  const last = server.mock.calls.at(-1)![0];
  expect(last.method).toBe('PUT');
  expect(new URL(last.url).pathname).toBe(`/api/workflows/${ID}`);
});
