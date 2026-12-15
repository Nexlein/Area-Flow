// Tests of the workflow builder: stacking blocks with "+", the Service-then-Action choice, key paths, the condition, and the server's refusals shown on the right block.
import { screen, waitFor, within } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { ApiRequestError } from '../src/shared/api/errors.ts';
import { Builder } from '../src/web/builder/Builder.tsx';
import { emptyDraft, type WorkflowDocument } from '../src/web/builder/model.ts';
import { about } from './support/builderAbout.ts';
import { expectAccessible } from './support/axe.ts';
import { renderWithI18n } from './support/render.tsx';

afterEach(() => localStorage.removeItem('area-flow.locale'));

type Save = (name: string, document: WorkflowDocument) => Promise<void>;

function mount(save: Save = () => Promise.resolve()) {
  const spy = vi.fn(save);
  const view = renderWithI18n(() => (
    <Builder about={about} initial={emptyDraft()} title="New workflow" save={spy} />
  ));
  return { ...view, save: spy };
}

// A block is a labelled region: its name starts with its title ("Trigger", "Step 2", "If true · Step 1")
const block = (title: RegExp) => within(screen.getByRole('region', { name: title }));
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

async function pickService(title: RegExp, service: string): Promise<void> {
  await userEvent.click(block(title).getByRole('button', { name: service }));
}

async function pickAction(title: RegExp, label: string, action: string): Promise<void> {
  await userEvent.selectOptions(block(title).getByRole('combobox', { name: label }), action);
}

/** A trigger from Mail: the one block every workflow starts with. */
async function fillTrigger(): Promise<void> {
  await pickService(/^Trigger/, 'Mail');
  await pickAction(/^Trigger/, 'When this happens', 'New email');
}

/** Adds a step at the end of the chain and makes it a "Chat: Send a message" with this text. */
async function addMessageStep(position: number, title: RegExp, message: string): Promise<void> {
  await click(`Add a block at position ${position}`);
  // Where the "+" also offers a condition, it first asks which one
  const asked = screen.queryByRole('button', { name: 'Add a step' });
  if (asked) await userEvent.click(asked);
  await pickService(title, 'Chat');
  await pickAction(title, 'Do this', 'Send a message');
  await userEvent.type(block(title).getByRole('textbox', { name: 'Message' }), message);
}

test('a new workflow is one trigger block, offering only the Services that can start a workflow', () => {
  mount();

  const trigger = block(/^Trigger/);
  expect(trigger.getByRole('button', { name: 'Mail' })).toBeInTheDocument();
  expect(trigger.queryByRole('button', { name: 'Chat' })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1, name: 'New workflow' })).toBeInTheDocument();
});

test('choosing a Service reveals its Actions, with the keyboard moved to the choice', async () => {
  mount();

  await pickService(/^Trigger/, 'Mail');

  const actions = block(/^Trigger · Mail/).getByRole('combobox', { name: 'When this happens' });
  await waitFor(() => expect(actions).toHaveFocus());
  expect(within(actions).getByRole('option', { name: 'New email' })).toBeInTheDocument();
});

test('a "+" adds a step that only offers Services with something to do, and takes the keyboard to it', async () => {
  mount();
  await fillTrigger();

  // Nothing follows the trigger yet, so the "+" asks: step or condition
  await click('Add a block at position 1');
  await click('Add a step');

  const step = screen.getByRole('region', { name: /^Step 1/ });
  await waitFor(() => expect(step).toHaveFocus());
  expect(within(step).getByRole('button', { name: 'Chat' })).toBeInTheDocument();
  expect(within(step).queryByRole('button', { name: 'Mail' })).not.toBeInTheDocument();
});

test('a value of an earlier block is inserted into a text as a key path', async () => {
  mount();
  await fillTrigger();
  await addMessageStep(1, /^Step 1/, 'Mail: ');

  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: /Insert a value from an earlier block in “Message”/ }),
    'New email: Subject',
  );

  expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue(
    'Mail: {{ trigger.subject }}',
  );
});

test('the condition is offered only at the end of the chain, and a "+" elsewhere adds a step at once', async () => {
  mount();
  await fillTrigger();
  await addMessageStep(1, /^Step 1/, 'First');

  // Before the step: a step goes in directly
  await click('Add a block at position 1');
  expect(screen.queryByRole('button', { name: 'Add a condition' })).not.toBeInTheDocument();
  expect(screen.getAllByRole('region', { name: /^Step \d/ })).toHaveLength(2);

  // After the last one: the "+" asks, and offers the condition
  await click('Add a block at position 3');
  expect(screen.getByRole('button', { name: 'Add a condition' })).toBeInTheDocument();
});

test('the condition holds two branches, each with its own "+", and no condition inside', async () => {
  mount();
  await fillTrigger();
  await click('Add a block at position 1');
  await click('Add a condition');

  expect(screen.getByRole('region', { name: 'Condition' })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'If true' })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Otherwise' })).toBeInTheDocument();
  // A "+" inside a branch adds a step straight away: a branch never asks about a condition
  await click('Add a block to “If true” at position 1');
  expect(screen.getByRole('region', { name: /^If true · Step 1/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add a condition' })).not.toBeInTheDocument();
});

test('saving a finished workflow sends the document the server stores', async () => {
  const { save } = mount();
  await userEvent.type(screen.getByRole('textbox', { name: /Workflow name/ }), 'Invoices');
  await fillTrigger();
  await click('Add a block at position 1');
  await click('Add a condition');
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'Value to check' }),
    'New email: Subject',
  );
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Is' }), 'containing');
  await userEvent.type(screen.getByRole('textbox', { name: 'Compare with' }), 'invoice');
  await click('Add a block to “If true” at position 1');
  await pickService(/^If true · Step 1/, 'Chat');
  await pickAction(/^If true · Step 1/, 'Do this', 'Send a message');
  await userEvent.type(
    block(/^If true · Step 1/).getByRole('textbox', { name: 'Message' }),
    'Invoice',
  );

  await click('Save workflow');

  await waitFor(() => expect(screen.getByText('Workflow saved.')).toBeInTheDocument());
  expect(save).toHaveBeenCalledWith('Invoices', {
    version: 1,
    trigger: { id: 'trigger', type: 'mail.new_email', params: {} },
    steps: [],
    condition: {
      left: { node: 'trigger', key: 'subject' },
      operator: 'contains',
      right: 'invoice',
      then: [{ id: 'node_2', type: 'chat.send', params: { message: 'Invoice' } }],
      else: [],
    },
  });
});

test('a block left unfinished is shown as such and nothing is sent', async () => {
  const { save } = mount();
  await userEvent.type(screen.getByRole('textbox', { name: /Workflow name/ }), 'Half done');

  await click('Save workflow');

  expect(block(/^Trigger/).getByText(/Finish this block/)).toBeInTheDocument();
  expect(save).not.toHaveBeenCalled();
});

test('a workflow without a name is not sent, and the name field says so', async () => {
  const { save } = mount();
  await fillTrigger();
  await addMessageStep(1, /^Step 1/, 'Hi');

  await click('Save workflow');

  expect(screen.getByRole('textbox', { name: /Workflow name/ })).toHaveAccessibleDescription(
    /Give your workflow a name/,
  );
  expect(save).not.toHaveBeenCalled();
});

test('the server refusing a parameter shows the reason on that field of that block, which takes the keyboard', async () => {
  const refused = new ApiRequestError(422, {
    code: 'WORKFLOW_INVALID',
    message: 'The workflow cannot run: see fields',
    fields: { 'steps.0.params.message': 'param_required' },
  });
  const { save } = mount(() => Promise.reject(refused));
  await userEvent.type(screen.getByRole('textbox', { name: /Workflow name/ }), 'Refused');
  await fillTrigger();
  await click('Add a block at position 1');
  await click('Add a step');
  await pickService(/^Step 1/, 'Chat');
  await pickAction(/^Step 1/, 'Do this', 'Send a message');

  await click('Save workflow');

  await waitFor(() => expect(save).toHaveBeenCalled());
  const message = block(/^Step 1/).getByRole('textbox', { name: /Message/ });
  await waitFor(() => expect(message).toHaveAccessibleDescription(/Fill in this field/));
  expect(screen.getByRole('region', { name: /^Step 1/ })).toHaveFocus();
  // The trigger was fine: no error there
  expect(block(/^Trigger/).queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.queryByText('Workflow saved.')).not.toBeInTheDocument();
});

test('a failure with no place in the workflow (the network) is shown above the blocks', async () => {
  mount(() => Promise.reject(new Error('offline')));
  await userEvent.type(screen.getByRole('textbox', { name: /Workflow name/ }), 'Offline');
  await fillTrigger();
  await addMessageStep(1, /^Step 1/, 'Hi');

  await click('Save workflow');

  expect(await screen.findByText(/server cannot be reached/i)).toBeInTheDocument();
});

test('a step moves down and up by button, keeps what it holds, and the move is announced', async () => {
  mount();
  await fillTrigger();
  await addMessageStep(1, /^Step 1/, 'Hi');
  await click('Add a block at position 2');
  await click('Add a step');

  expect(screen.getByRole('button', { name: 'Move Step 1 up' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Move Step 2 down' })).toBeDisabled();

  await click('Move Step 1 down');

  // The Chat block is now the second one, with its text
  const moved = screen.getByRole('region', { name: /^Step 2 · Chat/ });
  expect(within(moved).getByRole('textbox', { name: 'Message' })).toHaveValue('Hi');
  expect(screen.getByRole('status')).toHaveTextContent('Step 1 moved to position 2 of 2.');
});

test('removing a step brings the keyboard back to the block before it', async () => {
  mount();
  await fillTrigger();
  await click('Add a block at position 1');
  await click('Add a step');

  await click('Remove Step 1');

  expect(screen.queryByRole('region', { name: /^Step 1/ })).not.toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('region', { name: /^Trigger/ })).toHaveFocus());
  expect(screen.getByRole('status')).toHaveTextContent('Step 1 removed.');
});

test('the builder shows its texts in French when that is the language', async () => {
  localStorage.setItem('area-flow.locale', 'fr');
  mount();

  await pickService(/^Déclencheur/, 'Mail');

  const actions = block(/^Déclencheur · Mail/).getByRole('combobox', {
    name: 'Quand cela se produit',
  });
  expect(within(actions).getByRole('option', { name: 'Nouvel email' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Ajouter un bloc en position 1' })).toBeInTheDocument();
});

test('a built workflow, with its condition and branches, passes the page-level accessibility check', async () => {
  const { container } = mount();
  await fillTrigger();
  await addMessageStep(1, /^Step 1/, 'Hi');
  await click('Add a block at position 2');
  await click('Add a condition');
  await click('Add a block to “Otherwise” at position 1');

  await expectAccessible(container, { page: true });
});
