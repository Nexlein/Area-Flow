// Tests of the builder's save: it creates the workflow once, then replaces it, and passes the server's refusal on.
import { expect, test } from 'vitest';
import { ApiRequestError } from '../src/shared/api/errors.ts';
import type { WorkflowDocument } from '../src/web/builder/model.ts';
import { createWorkflowSaver } from '../src/web/screens/workflowsApi.ts';
import { json, stubServer } from './support/server.ts';

const ID = '8f7c1c2e-5d0a-4a52-9a53-0d3b1f6a2b10';

const document: WorkflowDocument = {
  version: 1,
  trigger: { id: 'trigger', type: 'mail.new_email', params: {} },
  steps: [{ id: 'node_2', type: 'chat.send', params: {} }],
  condition: null,
};

const requestOf = (server: ReturnType<typeof stubServer>, call: number): Request =>
  server.mock.calls[call]![0];
const pathOf = (request: Request): string => new URL(request.url).pathname;

test('the first save creates the workflow, the next one replaces it', async () => {
  const server = stubServer((request) => json(request.method === 'POST' ? 201 : 200, { id: ID }));
  const save = createWorkflowSaver();

  await save('Mine', document);
  await save('Renamed', document);

  const [first, second] = [requestOf(server, 0), requestOf(server, 1)];
  expect([first.method, pathOf(first)]).toEqual(['POST', '/api/workflows']);
  expect([second.method, pathOf(second)]).toEqual(['PUT', `/api/workflows/${ID}`]);
  expect(await second.json()).toEqual({ name: 'Renamed', document });
});

test('a refused creation passes the server’s error on, and the next save creates again', async () => {
  const refusal = { code: 'WORKFLOW_INVALID', message: 'no', fields: { steps: 'no_reaction' } };
  let refused = true;
  const server = stubServer(() => (refused ? json(422, refusal) : json(201, { id: ID })));
  const save = createWorkflowSaver();

  const error = await save('Mine', document).catch((failure: unknown) => failure);
  refused = false;
  await save('Mine', document);

  expect(error).toBeInstanceOf(ApiRequestError);
  expect(error).toMatchObject({ code: 'WORKFLOW_INVALID', fields: { steps: 'no_reaction' } });
  expect(requestOf(server, 1).method).toBe('POST');
});
