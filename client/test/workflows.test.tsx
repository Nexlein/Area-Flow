// Tests of the workflow screens: the list with its on/off switch, a refusal to turn one on, and the run history with
// each step's status and error, in both languages and without accessibility violations.
import { render, screen, within } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { session } from '../src/shared/session/session.ts';
import { App } from '../src/web/App.tsx';
import { expectAccessible } from './support/axe.ts';
import { json, stubServer } from './support/server.ts';

const MAIL = '019b0000-0000-7000-8000-000000000001';
const TICK = '019b0000-0000-7000-8000-000000000002';
const RUN_OK = '019b0000-0000-7000-8000-0000000000a1';
const RUN_FAILED = '019b0000-0000-7000-8000-0000000000a2';
const RUN_OLD = '019b0000-0000-7000-8000-0000000000a3';

const summary = (id: string, name: string, enabled: boolean) => ({
  id,
  name,
  enabled,
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z',
});

const document = {
  version: 1,
  trigger: { id: 'trigger', type: 'timer.every', params: { minutes: 5 } },
  steps: [{ id: 'node_2', type: 'ntfy.send_notification', params: { message: 'tick' } }],
  condition: null,
};

const run = (id: string, status: string, failure: unknown = null) => ({
  id,
  workflowId: MAIL,
  status,
  failure,
  startedAt: '2026-12-14T09:30:00.000Z',
  finishedAt: '2026-12-14T09:30:02.000Z',
});

const failedDetail = {
  ...run(RUN_FAILED, 'failed', {
    code: 'node_failed',
    node: 'node_2',
    message: 'the Service refused: 403',
  }),
  document,
  steps: [
    {
      nodeId: 'trigger',
      status: 'succeeded',
      outputs: { time: '2026-12-14T09:30:00.000Z', hour: 9 },
      error: null,
      logs: [],
      startedAt: '2026-12-14T09:30:00.000Z',
      finishedAt: '2026-12-14T09:30:00.000Z',
    },
    {
      nodeId: 'node_2',
      status: 'failed',
      outputs: null,
      error: 'the Service refused: 403',
      logs: [],
      startedAt: '2026-12-14T09:30:01.000Z',
      finishedAt: '2026-12-14T09:30:02.000Z',
    },
  ],
};

function open(path: string): void {
  session.start('token');
  window.history.replaceState({}, '', path);
}

/** Answers like the server, by method and path; anything else is a test mistake. */
function server(answers: Record<string, (request: Request) => Response>) {
  return stubServer((request) => {
    const url = new URL(request.url);
    const answer = answers[`${request.method} ${url.pathname.replace(/^\/api/, '')}`];
    if (!answer) throw new Error(`unexpected ${request.method} ${url.pathname}`);
    return answer(request);
  });
}

const workflows = () => [
  summary(MAIL, 'Mail to phone', false),
  summary(TICK, 'Every five minutes', true),
];

test('the list shows each workflow with its switch and a link to its runs', async () => {
  server({ 'GET /workflows': () => json(200, workflows()) });
  open('/workflows');
  const { container } = render(() => <App />);

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Your workflows' }),
  ).toBeInTheDocument();
  expect(await screen.findByRole('switch', { name: 'Mail to phone' })).not.toBeChecked();
  expect(screen.getByRole('switch', { name: 'Every five minutes' })).toBeChecked();
  expect(screen.getByRole('link', { name: 'Runs of Mail to phone' })).toHaveAttribute(
    'href',
    `/workflows/${MAIL}/runs`,
  );
  await expectAccessible(container, { page: true });
});

test('a user with no workflow is told so', async () => {
  server({ 'GET /workflows': () => json(200, []) });
  open('/workflows');
  render(() => <App />);

  expect(await screen.findByText('You have no workflow yet.')).toBeInTheDocument();
});

test('the switch turns a workflow on, then off, once the server has confirmed each change', async () => {
  const calls: string[] = [];
  server({
    'GET /workflows': () => json(200, workflows()),
    [`POST /workflows/${MAIL}/enable`]: () => {
      calls.push('enable');
      return json(200, { ...summary(MAIL, 'Mail to phone', true), document });
    },
    [`POST /workflows/${MAIL}/disable`]: () => {
      calls.push('disable');
      return json(200, { ...summary(MAIL, 'Mail to phone', false), document });
    },
  });
  open('/workflows');
  render(() => <App />);
  const toggle = await screen.findByRole('switch', { name: 'Mail to phone' });

  await userEvent.click(toggle);
  await expect.poll(() => toggle).toBeChecked();
  await userEvent.click(toggle);
  await expect.poll(() => toggle).not.toBeChecked();

  expect(calls).toEqual(['enable', 'disable']);
});

test('a workflow the server refuses to turn on stays off, with each faulty place named', async () => {
  server({
    'GET /workflows': () => json(200, workflows()),
    [`POST /workflows/${MAIL}/enable`]: () =>
      json(422, {
        code: 'WORKFLOW_INVALID',
        message: 'The workflow cannot run',
        fields: { 'steps.0.type': 'unknown_node_type', 'steps.1.params.text': 'out_of_range' },
      }),
  });
  open('/workflows');
  const { container } = render(() => <App />);

  await userEvent.click(await screen.findByRole('switch', { name: 'Mail to phone' }));

  const alert = await screen.findByRole('alert');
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
  render(() => <App />);

  await userEvent.click(await screen.findByRole('switch', { name: 'Every five minutes' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The change to Every five minutes was not saved.',
  );
  expect(screen.getByRole('switch', { name: 'Every five minutes' })).toBeChecked();
});

test('the list is in French when the language is French', async () => {
  server({ 'GET /workflows': () => json(200, workflows()) });
  open('/workflows');
  render(() => <App />);
  await screen.findByRole('switch', { name: 'Mail to phone' });

  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'fr');

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Vos workflows' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Exécutions de Mail to phone' })).toBeInTheDocument();
});

const history =
  (runs: unknown[], next: string | null = null) =>
  () =>
    json(200, { runs, next });
const detail = () => json(200, { ...summary(MAIL, 'Mail to phone', true), document });

test('the history lists each run with how it ended, and a failure says why', async () => {
  server({
    [`GET /workflows/${MAIL}`]: detail,
    [`GET /workflows/${MAIL}/runs`]: history([
      run(RUN_FAILED, 'failed', { code: 'node_failed', node: 'node_2', message: 'x' }),
      run(RUN_OK, 'succeeded'),
    ]),
  });
  open(`/workflows/${MAIL}/runs`);
  const { container } = render(() => <App />);

  expect(await screen.findByRole('heading', { level: 1, name: 'Run history' })).toBeInTheDocument();
  expect(await screen.findByText('Workflow: Mail to phone')).toBeInTheDocument();
  const items = await screen.findAllByRole('listitem');
  expect(items).toHaveLength(2);
  expect(items[0]).toHaveTextContent('Failed');
  expect(items[0]).toHaveTextContent('A step failed. Stopped at node_2.');
  expect(items[1]).toHaveTextContent('Succeeded');
  await expectAccessible(container, { page: true });
});

test('opening a run shows each step with its status and error, loaded once', async () => {
  let loads = 0;
  server({
    [`GET /workflows/${MAIL}`]: detail,
    [`GET /workflows/${MAIL}/runs`]: history([
      run(RUN_FAILED, 'failed', { code: 'node_failed', node: 'node_2', message: 'x' }),
    ]),
    [`GET /runs/${RUN_FAILED}`]: () => {
      loads++;
      return json(200, failedDetail);
    },
  });
  open(`/workflows/${MAIL}/runs`);
  const { container } = render(() => <App />);

  await userEvent.click(await screen.findByText(/Started/));

  const steps = await screen.findByRole('list', { name: 'Steps' });
  const [trigger, send] = within(steps).getAllByRole('listitem');
  expect(trigger).toHaveTextContent('Trigger (timer.every) Succeeded');
  expect(trigger).toHaveTextContent('Values published: time, hour');
  expect(send).toHaveTextContent('node_2 (ntfy.send_notification) Failed');
  expect(send).toHaveTextContent('Error: the Service refused: 403');
  await expectAccessible(container, { page: true });

  await userEvent.click(screen.getByText(/Started/));
  await userEvent.click(screen.getByText(/Started/));
  expect(loads).toBe(1);
});

test('older runs are fetched page by page, from where the last page ended', async () => {
  const befores: (string | null)[] = [];
  server({
    [`GET /workflows/${MAIL}`]: detail,
    [`GET /workflows/${MAIL}/runs`]: (request) => {
      const before = new URL(request.url).searchParams.get('before');
      befores.push(before);
      return before === null
        ? json(200, { runs: [run(RUN_OK, 'succeeded')], next: RUN_OK })
        : json(200, {
            runs: [run(RUN_OLD, 'failed', { code: 'interrupted', node: 'trigger', message: 'x' })],
            next: null,
          });
    },
  });
  open(`/workflows/${MAIL}/runs`);
  render(() => <App />);

  await userEvent.click(await screen.findByRole('button', { name: 'Show older runs' }));

  expect(await screen.findByText(/The server stopped during this run/)).toBeInTheDocument();
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  expect(befores).toEqual([null, RUN_OK]);
  // The last page: nothing more to ask for
  expect(screen.queryByRole('button', { name: 'Show older runs' })).not.toBeInTheDocument();
});

test('a workflow that has not run yet says so, and one that does not exist is reported', async () => {
  server({
    [`GET /workflows/${MAIL}`]: detail,
    [`GET /workflows/${MAIL}/runs`]: history([]),
    [`GET /workflows/${TICK}`]: () =>
      json(404, { code: 'WORKFLOW_NOT_FOUND', message: 'No such workflow' }),
    [`GET /workflows/${TICK}/runs`]: () =>
      json(404, { code: 'WORKFLOW_NOT_FOUND', message: 'No such workflow' }),
  });
  open(`/workflows/${MAIL}/runs`);
  const first = render(() => <App />);
  expect(await screen.findByText('This workflow has not run yet.')).toBeInTheDocument();
  first.unmount();

  open(`/workflows/${TICK}/runs`);
  render(() => <App />);
  expect(await screen.findByRole('alert')).toHaveTextContent('This workflow does not exist.');
});

test('the history is in French when the language is French', async () => {
  server({
    [`GET /workflows/${MAIL}`]: detail,
    [`GET /workflows/${MAIL}/runs`]: history([run(RUN_OK, 'succeeded')]),
  });
  open(`/workflows/${MAIL}/runs`);
  render(() => <App />);
  await screen.findByText('Succeeded');

  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'fr');

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Historique des exécutions' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Réussie')).toBeInTheDocument();
});

test('the page frame links to the workflows once logged in', async () => {
  server({ 'GET /workflows': () => json(200, []) });
  open('/workflows');
  render(() => <App />);

  expect(await screen.findByRole('link', { name: 'Workflows' })).toHaveAttribute(
    'href',
    '/workflows',
  );
});
