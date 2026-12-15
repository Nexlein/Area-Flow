// Tests of the workflow builder: cards that show only a Service and an Action, each block's own page for the rest, "+" to stack blocks, key paths, the condition, and the server's refusals shown on the right block.
import { createMemoryHistory, MemoryRouter, Route } from '@solidjs/router';
import { screen, waitFor, within } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { ApiRequestError } from '../src/shared/api/errors.ts';
import { BlockPage } from '../src/web/builder/BlockPage.tsx';
import { BuilderProvider } from '../src/web/builder/BuilderProvider.tsx';
import { emptyDraft, type WorkflowDocument } from '../src/web/builder/model.ts';
import { StackPage } from '../src/web/builder/StackPage.tsx';
import { about } from './support/builderAbout.ts';
import { expectAccessible } from './support/axe.ts';
import { renderWithI18n } from './support/render.tsx';

afterEach(() => localStorage.removeItem('area-flow.locale'));

type Save = (name: string, document: WorkflowDocument) => Promise<void>;

/** The two pages of the builder, as routes of a memory history: the draft lives in the provider above them, as in the app. */
function mount(save: Save = () => Promise.resolve(), at = '/') {
  const spy = vi.fn(save);
  const history = createMemoryHistory();
  history.set({ value: at, replace: true });
  const view = renderWithI18n(() => (
    <MemoryRouter
      history={history}
      root={(props) => (
        <BuilderProvider about={about} initial={emptyDraft()} basePath="/" save={spy}>
          {props.children}
        </BuilderProvider>
      )}
    >
      <Route path="/" component={StackPage} />
      <Route path="/:blockId" component={BlockPage} />
    </MemoryRouter>
  ));
  return { ...view, save: spy };
}

// A card is a labelled region: its name starts with its place ("Trigger", "Step 2", "If true · Step 1")
const card = (title: RegExp) => within(screen.getByRole('region', { name: title }));
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

const STACK = { level: 1, name: 'New workflow' } as const;

/** Opens the page of a block from its card, and waits until it is there. */
async function openBlock(title: RegExp): Promise<void> {
  await userEvent.click(card(title).getByRole('link'));
  await screen.findByRole('link', { name: 'Back to the workflow' });
}

/** Goes back to the stack from a block's page, and waits until it is there. */
async function back(): Promise<void> {
  await userEvent.click(screen.getByRole('link', { name: 'Back to the workflow' }));
  await screen.findByRole('heading', STACK);
}

/** A trigger from Mail: the one block every workflow starts with. */
async function fillTrigger(): Promise<void> {
  await openBlock(/^Trigger/);
  await userEvent.click(screen.getByRole('button', { name: 'Mail' }));
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'When this happens' }),
    'New email',
  );
  await back();
}

/** On a block's page: makes it a "Chat: Send a message", with this text when there is one. */
async function makeMessage(message?: string): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: 'Chat' }));
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'Do this' }),
    'Send a message',
  );
  if (message) await userEvent.type(screen.getByRole('textbox', { name: 'Message' }), message);
}

/** Adds a step at this position of the chain and fills it in. */
async function addMessageStep(position: number, title: RegExp, message: string): Promise<void> {
  await click(`Add a block at position ${position}`);
  // Where the "+" also offers a condition, it first asks which one
  const asked = screen.queryByRole('button', { name: 'Add a step' });
  if (asked) await userEvent.click(asked);
  await openBlock(title);
  await makeMessage(message);
  await back();
}

test('a new workflow is one trigger card with nothing to fill in on the stack', () => {
  mount();

  const trigger = card(/^Trigger/);
  expect(trigger.getByRole('link', { name: /Choose a Service/ })).toBeInTheDocument();
  expect(screen.getByRole('heading', STACK)).toBeInTheDocument();
  // The stack holds names and "+" only: no field but the workflow's name
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  expect(screen.getAllByRole('textbox')).toHaveLength(1);
});

test('a card shows only its Service and its Action, and its fields are on its own page', async () => {
  mount();
  await openBlock(/^Trigger/);
  await userEvent.click(screen.getByRole('button', { name: 'Mail' }));
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'When this happens' }),
    'New email',
  );

  // The block's own page: its heading names it, and the fields are here
  expect(screen.getByRole('heading', { level: 1, name: 'Trigger · Mail' })).toBeInTheDocument();

  await back();

  // Back on the stack, the draft is kept and the card says only the Service and the Action
  const trigger = card(/^Trigger/);
  expect(trigger.getByRole('link', { name: /Mail/ })).toBeInTheDocument();
  expect(trigger.getByText('New email')).toBeInTheDocument();
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
});

test('a trigger page offers only the Services that can start a workflow, with the keyboard moved to the Action', async () => {
  mount();
  await openBlock(/^Trigger/);

  expect(screen.getByRole('button', { name: 'Mail' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Chat' })).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Mail' }));

  const actions = screen.getByRole('combobox', { name: 'When this happens' });
  await waitFor(() => expect(actions).toHaveFocus());
  expect(within(actions).getByRole('option', { name: 'New email' })).toBeInTheDocument();
});

test('a "+" adds an empty step card and takes the keyboard to it; its page offers only Services with something to do', async () => {
  mount();
  await fillTrigger();

  // Nothing follows the trigger yet, so the "+" asks: step or condition
  await click('Add a block at position 1');
  await click('Add a step');

  const step = screen.getByRole('region', { name: /^Step 1/ });
  await waitFor(() => expect(step).toHaveFocus());
  await openBlock(/^Step 1/);
  expect(screen.getByRole('button', { name: 'Chat' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Mail' })).not.toBeInTheDocument();
});

test('a value of an earlier block is inserted into a text as a key path', async () => {
  mount();
  await fillTrigger();
  await click('Add a block at position 1');
  await click('Add a step');
  await openBlock(/^Step 1/);
  await makeMessage('Mail: ');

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

test('the condition card says what is checked once its page has been filled in', async () => {
  mount();
  await fillTrigger();
  await click('Add a block at position 1');
  await click('Add a condition');
  expect(screen.getByText('Choose what to check')).toBeInTheDocument();

  await openBlock(/^Condition$/);
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'Value to check' }),
    'New email: Subject',
  );
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Is' }), 'containing');
  await userEvent.type(screen.getByRole('textbox', { name: 'Compare with' }), 'invoice');
  await back();

  expect(screen.getByText('New email: Subject containing invoice')).toBeInTheDocument();
});

test('saving a finished workflow sends the document the server stores', async () => {
  const { save } = mount();
  await userEvent.type(screen.getByRole('textbox', { name: /Workflow name/ }), 'Invoices');
  await fillTrigger();
  await click('Add a block at position 1');
  await click('Add a condition');
  await openBlock(/^Condition$/);
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'Value to check' }),
    'New email: Subject',
  );
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Is' }), 'containing');
  await userEvent.type(screen.getByRole('textbox', { name: 'Compare with' }), 'invoice');
  await back();
  await click('Add a block to “If true” at position 1');
  await openBlock(/^If true · Step 1/);
  await makeMessage('Invoice');
  await back();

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

test('a block left unfinished is shown as such on its card and nothing is sent', async () => {
  const { save } = mount();
  await userEvent.type(screen.getByRole('textbox', { name: /Workflow name/ }), 'Half done');

  await click('Save workflow');

  expect(card(/^Trigger/).getByText(/Finish this block/)).toBeInTheDocument();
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

test('the server refusing a parameter shows the reason on that block, which takes the keyboard, and on that field of its page', async () => {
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
  await openBlock(/^Step 1/);
  await makeMessage();
  await back();

  await click('Save workflow');

  await waitFor(() => expect(save).toHaveBeenCalled());
  // On the stack: the card says what is wrong, and the trigger, which was fine, says nothing
  await waitFor(() => expect(card(/^Step 1/).getByText('Fill in this field.')).toBeInTheDocument());
  expect(screen.getByRole('region', { name: /^Step 1/ })).toHaveFocus();
  expect(card(/^Trigger/).queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.queryByText('Workflow saved.')).not.toBeInTheDocument();

  // On its page: the reason is on the field itself
  await openBlock(/^Step 1/);
  expect(screen.getByRole('textbox', { name: /Message/ })).toHaveAccessibleDescription(
    /Fill in this field/,
  );
});

test('a failure with no place in the workflow (the network) is shown above the blocks', async () => {
  mount(() => Promise.reject(new Error('offline')));
  await userEvent.type(screen.getByRole('textbox', { name: /Workflow name/ }), 'Offline');
  await fillTrigger();
  await addMessageStep(1, /^Step 1/, 'Hi');

  await click('Save workflow');

  expect(await screen.findByText(/server cannot be reached/i)).toBeInTheDocument();
});

test('a step moves down and up by button on its page, keeps what it holds, and the move is announced', async () => {
  mount();
  await fillTrigger();
  await addMessageStep(1, /^Step 1/, 'Hi');
  await click('Add a block at position 2');
  await click('Add a step');

  await openBlock(/^Step 1/);
  expect(screen.getByRole('button', { name: 'Move Step 1 up' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Move Step 1 down' })).toBeEnabled();

  await click('Move Step 1 down');

  // The Chat block is now the second one, with its text
  expect(screen.getByRole('heading', { level: 1, name: 'Step 2 · Chat' })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('Hi');
  expect(screen.getByRole('button', { name: 'Move Step 2 down' })).toBeDisabled();
  expect(screen.getByRole('status')).toHaveTextContent('Step 1 moved to position 2 of 2.');
});

test('removing a step on its page returns to the stack, where it is gone and the removal is announced', async () => {
  mount();
  await fillTrigger();
  await click('Add a block at position 1');
  await click('Add a step');
  await openBlock(/^Step 1/);

  await click('Remove Step 1');

  expect(await screen.findByRole('heading', STACK)).toBeInTheDocument();
  expect(screen.queryByRole('region', { name: /^Step 1/ })).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Step 1 removed.');
});

test('the page of a block the draft does not hold (a reload) sends the user back to the stack', async () => {
  mount(undefined, '/node_9');

  expect(await screen.findByRole('heading', STACK)).toBeInTheDocument();
});

test('the builder shows its texts in French when that is the language', async () => {
  localStorage.setItem('area-flow.locale', 'fr');
  mount();

  await userEvent.click(
    within(screen.getByRole('region', { name: /^Déclencheur/ })).getByRole('link'),
  );
  await screen.findByRole('link', { name: 'Retour au workflow' });
  await userEvent.click(screen.getByRole('button', { name: 'Mail' }));

  const actions = screen.getByRole('combobox', { name: 'Quand cela se produit' });
  expect(within(actions).getByRole('option', { name: 'Nouvel email' })).toBeInTheDocument();

  await userEvent.click(screen.getByRole('link', { name: 'Retour au workflow' }));
  expect(
    await screen.findByRole('button', { name: 'Ajouter un bloc en position 1' }),
  ).toBeInTheDocument();
});

test('the stack, with its condition and branches, passes the page-level accessibility check', async () => {
  const { container } = mount();
  await fillTrigger();
  await addMessageStep(1, /^Step 1/, 'Hi');
  await click('Add a block at position 2');
  await click('Add a condition');
  await click('Add a block to “Otherwise” at position 1');

  await expectAccessible(container, { page: true });
});

test('a block’s page passes the page-level accessibility check', async () => {
  const { container } = mount();
  await fillTrigger();
  await addMessageStep(1, /^Step 1/, 'Hi');
  await openBlock(/^Step 1/);

  await expectAccessible(container, { page: true });
});
