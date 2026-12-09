// Tests of the workflow builder screen: a workflow built from the server's catalogue is saved as the document the server
// expects, key paths come only from earlier nodes, and the server's save errors land on the node they are about.
import { render, screen, waitFor, within } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { session } from '../src/shared/session/session.ts';
import type { Workflow } from '../src/web/builder/model.ts';
import { App } from '../src/web/App.tsx';
import { ABOUT } from './support/about.ts';
import { expectAccessible } from './support/axe.ts';
import { json, stubServer } from './support/server.ts';

const ID = '018f0000-0000-7000-8000-000000000001';

/** A saved workflow: the trigger and two messages, the second able to read the first. */
const SAVED: Workflow = {
  version: 1,
  trigger: { id: 'trigger', type: 'demo.new_email', params: {} },
  steps: [
    { id: 'node_2', type: 'demo.send', params: { text: 'first' } },
    { id: 'node_3', type: 'demo.send', params: { text: 'second' } },
  ],
  condition: null,
};

const view = (name: string, document: Workflow) => ({
  id: ID,
  name,
  enabled: false,
  document,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

interface Scripted {
  /** What the next save answers; by default it succeeds. */
  save?: () => Response;
  /** The workflow GET /workflows/:id answers with. */
  stored?: Workflow;
}

/** The server: the catalogue, the saved workflow, and a save that records what the builder sent. */
function server(scripted: Scripted = {}) {
  const sent: { method: string; body: { name: string; document: Workflow } }[] = [];
  const mock = stubServer(async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/about.json') return json(200, ABOUT);
    if (request.method === 'GET' && pathname === `/api/workflows/${ID}`) {
      return json(200, view('Saved', scripted.stored ?? SAVED));
    }
    if (pathname === '/api/workflows' || pathname === `/api/workflows/${ID}`) {
      const body = (await request.json()) as { name: string; document: Workflow };
      sent.push({ method: request.method, body });
      return (
        scripted.save?.() ??
        json(request.method === 'POST' ? 201 : 200, view(body.name, body.document))
      );
    }
    return json(404, { code: 'NOT_FOUND', message: 'no such route' });
  });
  return { mock, sent };
}

function open(path: string): ReturnType<typeof render> {
  session.start('token');
  window.history.replaceState({}, '', path);
  return render(() => <App />);
}

const select = (name: string, index = 0) => screen.getAllByRole('combobox', { name })[index]!;

test('a new workflow is built from the catalogue and saved as the document the server expects', async () => {
  const { sent } = server();
  open('/workflows/new');
  expect(
    await screen.findByRole('heading', { level: 1, name: 'New workflow' }),
  ).toBeInTheDocument();
  // The catalogue loads after the heading: wait for the form itself
  await screen.findByRole('textbox', { name: 'Name' });

  await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Invoices');
  await userEvent.selectOptions(select('When this happens'), 'Demo: New email');
  // Two reactions: a message that reads the subject, then a line
  await userEvent.selectOptions(select('Reaction to add'), 'Demo: Send a message');
  await userEvent.click(screen.getAllByRole('button', { name: 'Add' })[0]!);
  await userEvent.selectOptions(select('Reaction to add'), 'Demo: Write a line');
  await userEvent.click(screen.getAllByRole('button', { name: 'Add' })[0]!);
  await userEvent.type(screen.getByRole('textbox', { name: 'Message' }), 'Mail: ');
  await userEvent.selectOptions(select('Insert data from an earlier node'), 'New email: Subject');
  // The condition compares the subject, and sends one message when it matches
  await userEvent.click(screen.getByRole('button', { name: 'Add a condition' }));
  await userEvent.selectOptions(select('Operator'), 'contains');
  await userEvent.type(screen.getByRole('textbox', { name: 'With' }), 'invoice');
  await userEvent.selectOptions(select('Reaction to add', 1), 'Demo: Send a message');
  await userEvent.click(screen.getAllByRole('button', { name: 'Add' })[1]!);
  const branch = screen.getByRole('region', { name: 'If true, step 1: Send a message' });
  await userEvent.type(within(branch).getByRole('textbox', { name: 'Message' }), 'hi');

  await userEvent.click(screen.getByRole('button', { name: 'Save workflow' }));

  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toEqual({
    method: 'POST',
    body: {
      name: 'Invoices',
      document: {
        version: 1,
        trigger: { id: 'trigger', type: 'demo.new_email', params: {} },
        steps: [
          { id: 'node_2', type: 'demo.send', params: { text: 'Mail: {{ trigger.subject }}' } },
          { id: 'node_3', type: 'demo.log', params: { level: 'info' } },
        ],
        condition: {
          left: { node: 'trigger', key: 'subject' },
          operator: 'contains',
          right: 'invoice',
          then: [{ id: 'node_4', type: 'demo.send', params: { text: 'hi' } }],
          else: [],
        },
      },
    },
  });
  // A saved workflow opens in the editor, under its own address
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Edit workflow' }),
  ).toBeInTheDocument();
  expect(window.location.pathname).toBe(`/workflows/${ID}`);
});

test('without a name or a trigger nothing is sent, and the summary says what is missing', async () => {
  const { mock } = server();
  open('/workflows/new');
  await screen.findByRole('button', { name: 'Save workflow' });
  mock.mockClear();

  await userEvent.click(screen.getByRole('button', { name: 'Save workflow' }));

  const summary = await screen.findByRole('group', { name: 'Fix the following to continue' });
  expect(
    within(summary).getByRole('link', { name: 'Give the workflow a name.' }),
  ).toBeInTheDocument();
  expect(
    within(summary).getByRole('link', { name: 'Trigger: Choose a trigger.' }),
  ).toBeInTheDocument();
  expect(mock).not.toHaveBeenCalled();
});

test('a parameter reads only what the nodes before it publish', async () => {
  server();
  open(`/workflows/${ID}`);
  const first = await screen.findByRole('region', { name: 'Step 1: Send a message' });
  const second = screen.getByRole('region', { name: 'Step 2: Send a message' });
  const insertable = (card: HTMLElement) =>
    within(within(card).getByRole('combobox', { name: 'Insert data from an earlier node' }))
      .getAllByRole('option')
      .map((option) => option.textContent);

  expect(insertable(first)).toEqual([
    'Choose a value to insert',
    'New email: Subject',
    'New email: Size',
    'New email: Urgent (not always present)',
  ]);
  // The second step also reads what the first one sent
  expect(insertable(second)).toContain('Send a message: Sent text');
  // The trigger takes fixed values only: nothing to insert in it
  expect(
    screen.queryAllByRole('combobox', { name: 'Insert data from an earlier node' }),
  ).toHaveLength(2);
});

test('moving a reaction down swaps it, keeps its id, and keeps focus on the button', async () => {
  const { sent } = server();
  open(`/workflows/${ID}`);
  await screen.findByRole('region', { name: 'Step 1: Send a message' });

  const down = screen.getByRole('button', { name: 'Move Step 1: Send a message down' });
  await userEvent.click(down);

  const texts = screen
    .getAllByRole('textbox', { name: 'Message' })
    .map((box) => (box as HTMLInputElement).value);
  expect(texts).toEqual(['second', 'first']);
  await waitFor(() => expect(down).toHaveFocus());
  // The first of the list cannot go up, and says so without losing focus
  expect(screen.getByRole('button', { name: 'Move Step 1: Send a message up' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );

  await userEvent.click(screen.getByRole('button', { name: 'Save workflow' }));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]?.method).toBe('PUT');
  expect(sent[0]?.body.document.steps.map((step) => step.id)).toEqual(['node_3', 'node_2']);
});

test("the server's errors land on the node they are about, listed in a summary that leads to the field", async () => {
  server({
    save: () =>
      json(422, {
        code: 'WORKFLOW_INVALID',
        message: 'The workflow cannot run: see fields',
        fields: {
          'steps.0.params.text': 'param_required',
          'steps.1.type': 'unknown_node_type',
          'steps.1.params.text': 'key_path_malformed',
        },
      }),
  });
  open(`/workflows/${ID}`);
  await screen.findByRole('region', { name: 'Step 1: Send a message' });

  await userEvent.click(screen.getByRole('button', { name: 'Save workflow' }));

  const summary = await screen.findByRole('group', { name: 'Fix the following to continue' });
  await waitFor(() => expect(summary).toHaveFocus());
  const link = within(summary).getByRole('link', { name: 'Step 1: Fill in this field.' });
  expect(
    within(summary).getByRole('link', {
      name: 'Step 2: A piece of data is written wrongly. Insert it again from the list.',
    }),
  ).toBeInTheDocument();
  // Each error also shows beside its field, inside its own node
  const second = screen.getByRole('region', { name: 'Step 2: Send a message' });
  expect(within(second).getByText(/Insert it again from the list/)).toBeInTheDocument();
  // A problem of the node itself, which has no field, shows in its card
  expect(within(second).getByText(/does not offer this node any more/)).toBeInTheDocument();

  await userEvent.click(link);
  expect(
    within(screen.getByRole('region', { name: 'Step 1: Send a message' })).getByRole('textbox', {
      name: 'Message',
    }),
  ).toHaveFocus();
});

test('a lost network is worded as on every screen, and the work is kept', async () => {
  server({ save: () => Promise.reject(new TypeError('Failed to fetch')) as never });
  open(`/workflows/${ID}`);
  await screen.findByRole('region', { name: 'Step 1: Send a message' });

  await userEvent.click(screen.getByRole('button', { name: 'Save workflow' }));

  const summary = await screen.findByRole('group', { name: 'Fix the following to continue' });
  expect(
    within(summary).getByText('The server cannot be reached. Check your connection and try again.'),
  ).toBeInTheDocument();
  expect(screen.getAllByRole('textbox', { name: 'Message' })).toHaveLength(2);
});

test('a saved edit says so', async () => {
  server();
  open(`/workflows/${ID}`);
  await screen.findByRole('region', { name: 'Step 1: Send a message' });

  await userEvent.click(screen.getByRole('button', { name: 'Save workflow' }));

  expect(await screen.findByText('Workflow saved.')).toBeInTheDocument();
});

test('the whole builder, texts of the server included, switches to French', async () => {
  server();
  open(`/workflows/${ID}`);
  await screen.findByRole('region', { name: 'Step 1: Send a message' });

  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'Français');

  expect(
    screen.getByRole('heading', { level: 1, name: 'Modifier le workflow' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Nom' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Quand ceci se produit' })).toBeInTheDocument();
  // A Service's own texts come in both languages from the server
  expect(screen.getByRole('region', { name: 'Étape 1 : Envoyer un message' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Enregistrer le workflow' })).toBeInTheDocument();
});

test('an unknown workflow shows the shared error, not a builder', async () => {
  stubServer((request) =>
    new URL(request.url).pathname === '/api/about.json'
      ? json(200, ABOUT)
      : json(404, { code: 'WORKFLOW_NOT_FOUND', message: 'No such workflow' }),
  );
  open(`/workflows/${ID}`);

  expect(
    await screen.findByText('This workflow does not exist, or it is not yours.'),
  ).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Save workflow' })).not.toBeInTheDocument();
});

test('the empty builder and a built one pass the page-level accessibility check', async () => {
  server();
  const empty = open('/workflows/new');
  await screen.findByRole('button', { name: 'Save workflow' });
  await expectAccessible(empty.container, { page: true });
  empty.unmount();

  server({
    stored: {
      ...SAVED,
      condition: {
        left: { node: 'trigger', key: 'subject' },
        operator: 'contains',
        right: 'invoice',
        then: [{ id: 'node_4', type: 'demo.send', params: { text: 'hi' } }],
        else: [],
      },
    },
  });
  const built = open(`/workflows/${ID}`);
  await screen.findByRole('region', { name: 'Step 1: Send a message' });
  await expectAccessible(built.container, { page: true });
});
