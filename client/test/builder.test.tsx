// Tests of the workflow builder screen: a workflow built from the server's catalogue is saved as the document the server
// expects, key paths come only from earlier nodes, and the server's save errors land on the node they are about.
import { fireEvent, render, screen, waitFor, within } from '@solidjs/testing-library';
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
  /** What the next save answers; by default it succeeds. A promise holds the answer back. */
  save?: () => Response | Promise<Response>;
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

/** The add rows are told apart by their list: "Reaction to add: Then do". */
const ADD = /^Reaction to add/;
const select = (name: string | RegExp, index = 0) =>
  screen.getAllByRole('combobox', { name })[index]!;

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
  await userEvent.selectOptions(select(ADD), 'Demo: Send a message');
  await userEvent.click(screen.getAllByRole('button', { name: /^Add to / })[0]!);
  await userEvent.selectOptions(select(ADD), 'Demo: Write a line');
  await userEvent.click(screen.getAllByRole('button', { name: /^Add to / })[0]!);
  await userEvent.type(screen.getByRole('textbox', { name: 'Message' }), 'Mail: ');
  await userEvent.selectOptions(select('Insert data from an earlier node'), 'New email: Subject');
  // The condition compares the subject, and sends one message when it matches
  await userEvent.click(screen.getByRole('button', { name: 'Add a condition' }));
  await userEvent.selectOptions(select('Operator'), 'contains');
  await userEvent.type(screen.getByRole('textbox', { name: 'With' }), 'invoice');
  await userEvent.selectOptions(select(ADD, 1), 'Demo: Send a message');
  await userEvent.click(screen.getAllByRole('button', { name: /^Add to / })[1]!);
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
  server({ save: () => Promise.reject(new TypeError('Failed to fetch')) });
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

const SAVED_WITH_CONDITION: Workflow = {
  ...SAVED,
  condition: {
    left: { node: 'trigger', key: 'size' },
    operator: 'greater_than',
    right: 3,
    then: [{ id: 'node_4', type: 'demo.send', params: { text: 'big' } }],
    else: [],
  },
};

const REFUSED = (fields: Record<string, string>) => () =>
  json(422, { code: 'WORKFLOW_INVALID', message: 'The workflow cannot run: see fields', fields });

test("after a move, the server's error for a place lands on the node that is there now", async () => {
  // The server answered for the document as it was sent: `steps.0` is the node that moved to the top
  server({ save: REFUSED({ 'steps.0.params.text': 'param_required' }) });
  open(`/workflows/${ID}`);
  await screen.findByRole('region', { name: 'Step 1: Send a message' });
  await userEvent.click(screen.getByRole('button', { name: 'Move Step 2: Send a message up' }));
  const card = (n: number) => screen.getByRole('region', { name: `Step ${n}: Send a message` });

  await userEvent.click(screen.getByRole('button', { name: 'Save workflow' }));
  await screen.findByRole('group', { name: 'Fix the following to continue' });
  expect(within(card(1)).getByText(/Fill in this field/)).toBeInTheDocument();
  expect(within(card(2)).queryByText(/Fill in this field/)).not.toBeInTheDocument();

  // Moving again: the old error is about a document that no longer exists, so it goes instead of landing elsewhere
  await userEvent.click(screen.getByRole('button', { name: 'Move Step 1: Send a message down' }));
  expect(screen.queryByText(/Fill in this field/)).not.toBeInTheDocument();
  expect(
    screen.queryByRole('group', { name: 'Fix the following to continue' }),
  ).not.toBeInTheDocument();
});

test('every field of the page keeps its own id when reactions move, are removed and added', async () => {
  server();
  open(`/workflows/${ID}`);
  await screen.findByRole('region', { name: 'Step 1: Send a message' });

  await userEvent.click(screen.getByRole('button', { name: 'Move Step 1: Send a message down' }));
  await userEvent.click(screen.getByRole('button', { name: 'Remove Step 1: Send a message' }));
  await userEvent.selectOptions(select(ADD), 'Demo: Send a message');
  await userEvent.click(screen.getAllByRole('button', { name: /^Add to / })[0]!);

  const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
  expect(new Set(ids).size).toBe(ids.length);
  // Each label still points at the control it names
  for (const box of screen.getAllByRole('textbox', { name: 'Message' })) {
    expect(document.querySelector(`label[for="${box.id}"]`)).not.toBeNull();
  }
});

test('removing a reaction puts focus on the one that took its place, or on the add list', async () => {
  server();
  open(`/workflows/${ID}`);
  await screen.findByRole('region', { name: 'Step 1: Send a message' });

  await userEvent.click(screen.getByRole('button', { name: 'Remove Step 1: Send a message' }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { name: 'Step 1: Send a message' })).toHaveFocus(),
  );

  await userEvent.click(screen.getByRole('button', { name: 'Remove Step 1: Send a message' }));
  await waitFor(() => expect(select(ADD)).toHaveFocus());
});

test('errors in a branch show on its card, and a summary link about a node itself leads to its heading', async () => {
  server({
    stored: SAVED_WITH_CONDITION,
    save: REFUSED({
      'condition.then.0.params.text': 'unknown_key',
      'condition.then.0.type': 'unknown_node_type',
      'steps.1.id': 'duplicate_node_id',
    }),
  });
  open(`/workflows/${ID}`);
  await screen.findByRole('region', { name: 'If true, step 1: Send a message' });

  await userEvent.click(screen.getByRole('button', { name: 'Save workflow' }));

  const summary = await screen.findByRole('group', { name: 'Fix the following to continue' });
  const branch = screen.getByRole('region', { name: 'If true, step 1: Send a message' });
  expect(within(branch).getByText(/does not offer this node any more/)).toBeInTheDocument();
  expect(
    within(screen.getByRole('region', { name: 'Step 2: Send a message' })).getByText(
      /wrong identifier|identifier/i,
    ),
  ).toBeInTheDocument();
  // `.type` has no field: the link lands on the card's heading, which a keyboard user can reach
  await userEvent.click(within(summary).getByRole('link', { name: /does not offer this node/ }));
  expect(within(branch).getByRole('heading', { level: 4 })).toHaveFocus();
});

test('the cards of a branch are one level under its own heading', async () => {
  server({ stored: SAVED_WITH_CONDITION });
  open(`/workflows/${ID}`);
  const branch = await screen.findByRole('region', { name: 'If true, step 1: Send a message' });

  expect(within(branch).getByRole('heading', { level: 4 })).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 3, name: 'If it is true' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 3, name: 'Step 1: Send a message' })).toBeVisible();
});

test('the add rows are named by their list', async () => {
  server({ stored: SAVED_WITH_CONDITION });
  open(`/workflows/${ID}`);
  await screen.findByRole('region', { name: 'If true, step 1: Send a message' });

  expect(select('Reaction to add: Then do')).toBeInTheDocument();
  expect(select('Reaction to add: If it is true')).toBeInTheDocument();
  expect(select('Reaction to add: Otherwise')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Add to Otherwise' })).toBeInTheDocument();
});

test('a number keeps what is typed, and an emptied condition value is not sent as the old one', async () => {
  const { sent } = server({ stored: SAVED_WITH_CONDITION });
  open(`/workflows/${ID}`);
  const first = await screen.findByRole('region', { name: 'Step 1: Send a message' });

  // What is typed stays in the field (a decimal point included), and the number is what the document holds
  const size = within(first).getByRole('spinbutton', { name: 'Enter a value' });
  await userEvent.type(size, '1.5');
  expect(size).toHaveValue(1.5);
  await userEvent.clear(size);
  expect(size).toHaveValue(null);
  await userEvent.type(size, '2.5');

  // The condition's value, emptied: nothing is sent, the field says what is missing
  const right = screen.getByRole('spinbutton', { name: 'With' });
  await userEvent.clear(right);
  await userEvent.click(screen.getByRole('button', { name: 'Save workflow' }));
  expect((await screen.findAllByText(/Enter a number to compare with/)).length).toBeGreaterThan(1);
  expect(sent).toHaveLength(0);

  await userEvent.type(right, '5');
  await userEvent.click(screen.getByRole('button', { name: 'Save workflow' }));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]?.body.document.condition?.right).toBe(5);
  expect(sent[0]?.body.document.steps[0]?.params['size']).toBe(2.5);
});

test('the saved message goes with the next edit, and a created workflow says it was saved', async () => {
  server();
  open(`/workflows/${ID}`);
  await screen.findByRole('region', { name: 'Step 1: Send a message' });
  await userEvent.click(screen.getByRole('button', { name: 'Save workflow' }));
  expect(await screen.findByText('Workflow saved.')).toBeInTheDocument();

  await userEvent.type(screen.getByRole('textbox', { name: /^Name/ }), '!');
  expect(screen.queryByText('Workflow saved.')).not.toBeInTheDocument();
});

test('a new workflow, once created, shows the confirmation on its own screen', async () => {
  server();
  open('/workflows/new');
  await screen.findByRole('textbox', { name: /^Name/ });
  await userEvent.type(screen.getByRole('textbox', { name: /^Name/ }), 'Invoices');
  await userEvent.selectOptions(select('When this happens'), 'Demo: New email');
  await userEvent.selectOptions(select(ADD), 'Demo: Write a line');
  await userEvent.click(screen.getAllByRole('button', { name: /^Add to / })[0]!);

  await userEvent.click(screen.getByRole('button', { name: 'Save workflow' }));

  expect(await screen.findByText('Workflow saved.')).toBeInTheDocument();
});

test('a name is limited to what the server accepts', async () => {
  server();
  open('/workflows/new');
  expect(await screen.findByRole('textbox', { name: /^Name/ })).toHaveAttribute('maxlength', '100');
});

test('a number field is never written while the user types in it', async () => {
  server({ stored: SAVED_WITH_CONDITION });
  open(`/workflows/${ID}`);
  const first = await screen.findByRole('region', { name: 'Step 1: Send a message' });
  const fields = [
    within(first).getByRole('spinbutton', { name: 'Enter a value' }),
    screen.getByRole('spinbutton', { name: 'With' }),
  ];

  // In a browser, `1.5` then Backspace leaves `1.` on screen while the field reports `1`. jsdom cannot show that text,
  // so the test watches for what would erase it: any write of the value in answer to the typing.
  const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!;
  for (const field of fields) {
    const writes: string[] = [];
    native.set!.call(field, '1.5');
    fireEvent.input(field);
    native.set!.call(field, '1');
    Object.defineProperty(field, 'value', {
      configurable: true,
      get: (): unknown => native.get!.call(field),
      set: (value: string) => {
        writes.push(value);
        native.set!.call(field, value);
      },
    });
    fireEvent.input(field);
    expect(writes).toEqual([]);
  }
});

test('the fields take no input while a save is in flight', async () => {
  let answer: (response: Response) => void = () => {};
  const { sent } = server({
    save: () =>
      new Promise<Response>((resolve) => {
        answer = resolve;
      }),
  });
  open(`/workflows/${ID}`);
  const name = await screen.findByRole('textbox', { name: /^Name/ });

  // Enter in a field submits, so the focus is inside what becomes inert
  await userEvent.type(name, '{Enter}');
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(name.closest('[inert]')).not.toBeNull();
  const save = screen.getByRole('button', { name: 'Save workflow' });
  expect(save.closest('[inert]')).toBeNull();

  answer(json(200, view('Saved', SAVED)));
  expect(await screen.findByText('Workflow saved.')).toBeInTheDocument();
  expect(name.closest('[inert]')).toBeNull();
  expect(name).toHaveFocus();
});

test('the error state passes the page-level accessibility check', async () => {
  server({
    stored: SAVED_WITH_CONDITION,
    save: REFUSED({
      'steps.0.params.text': 'param_required',
      'condition.then.0.type': 'unknown_node_type',
      'condition.right': 'right_type_mismatch',
    }),
  });
  const screenUnderTest = open(`/workflows/${ID}`);
  await screen.findByRole('region', { name: 'Step 1: Send a message' });
  await userEvent.click(screen.getByRole('button', { name: 'Save workflow' }));
  await screen.findByRole('group', { name: 'Fix the following to continue' });

  await expectAccessible(screenUnderTest.container, { page: true });
});
