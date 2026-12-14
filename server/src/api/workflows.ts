// Workflow management: create, read, list, edit, delete, enable and disable the caller's workflows, each saved only
// after the save check. Rules: docs/architecture/workflow-model.md.
import type { FastifyInstance } from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { Type, type Static } from 'typebox';
import type { Registry } from '../engine/contract/index.ts';
import { STORABLE_TEXT, validateWorkflow, Workflow } from '../engine/workflow/index.ts';
import type { StoredWorkflow, WorkflowStore } from '../workflows/store.ts';
import { NoContent } from './accounts.ts';
import { sessionOf } from './auth.ts';
import { HttpError, errorResponses } from './errors.ts';

export interface WorkflowDeps {
  store: WorkflowStore;
  /** What the save check reads: the node types the Services declare. */
  registry: Registry;
}

/** Registered once on the app; the route schemas refer to it, so the OpenAPI has one `Workflow`. */
export const WorkflowRef = Type.Unsafe<Workflow>({ $ref: 'Workflow#' });

// At least one visible character (the lookahead), and only characters PostgreSQL can store
const Name = Type.String({ pattern: `^(?=\\s*\\S)${STORABLE_TEXT.slice(1)}`, maxLength: 100 });
const WorkflowBody = Type.Object(
  { name: Name, document: WorkflowRef },
  { additionalProperties: false },
);
const WorkflowView = Type.Object(
  {
    id: Type.String({ format: 'uuid' }),
    name: Name,
    enabled: Type.Boolean(),
    document: WorkflowRef,
    createdAt: Type.String({ format: 'date-time' }),
    updatedAt: Type.String({ format: 'date-time' }),
  },
  { additionalProperties: false },
);
const Id = Type.Object({ id: Type.String({ format: 'uuid' }) });

function view(workflow: StoredWorkflow): Static<typeof WorkflowView> {
  return {
    id: workflow.id,
    name: workflow.name,
    enabled: workflow.enabled,
    document: workflow.document,
    createdAt: workflow.createdAt.toISOString(),
    updatedAt: workflow.updatedAt.toISOString(),
  };
}

const SAVE_ERRORS =
  'A workflow that cannot run is refused with 422 `WORKFLOW_INVALID`; `fields` maps each faulty place of the document ' +
  '(`steps.0.params.message`) to a code the client translates, all of them at once.';

export function workflowRoutes(fastify: FastifyInstance, { store, registry }: WorkflowDeps): void {
  const app = fastify.withTypeProvider<TypeBoxTypeProvider>();
  app.addSchema(Workflow);

  /** The save check, as the one error every route that saves or enables answers with. */
  function assertRunnable(document: Workflow): void {
    const check = validateWorkflow(document, registry);
    if (!check.ok) {
      throw new HttpError(
        422,
        'WORKFLOW_INVALID',
        'The workflow cannot run: see fields',
        check.fields,
      );
    }
  }

  function notFound(): HttpError {
    return new HttpError(404, 'WORKFLOW_NOT_FOUND', 'No such workflow');
  }

  app.post(
    '/workflows',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Create a workflow',
        description: `Saved disabled. ${SAVE_ERRORS}`,
        body: WorkflowBody,
        response: { 201: WorkflowView, ...errorResponses(422) },
      },
    },
    async (request, reply) => {
      assertRunnable(request.body.document);
      const created = await store.create(
        sessionOf(request).userId,
        request.body.name,
        request.body.document,
      );
      return reply.code(201).send(view(created));
    },
  );

  app.get(
    '/workflows',
    {
      schema: {
        tags: ['workflows'],
        summary: "List the caller's workflows, newest first",
        response: { 200: Type.Array(WorkflowView) },
      },
    },
    async (request) => (await store.list(sessionOf(request).userId)).map(view),
  );

  app.get(
    '/workflows/:id',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Read a workflow',
        params: Id,
        response: { 200: WorkflowView, ...errorResponses(404) },
      },
    },
    async (request) => {
      const workflow = await store.get(sessionOf(request).userId, request.params.id);
      if (!workflow) throw notFound();
      return view(workflow);
    },
  );

  app.put(
    '/workflows/:id',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Replace the name and the document of a workflow',
        description:
          `${SAVE_ERRORS} The workflow keeps its id and its on/off state. Editing the trigger (its type or parameters) ` +
          'makes the next poll a first poll, so events from before the edit do not fire it.',
        params: Id,
        body: WorkflowBody,
        response: { 200: WorkflowView, ...errorResponses(404, 422) },
      },
    },
    async (request) => {
      assertRunnable(request.body.document);
      const updated = await store.update(
        sessionOf(request).userId,
        request.params.id,
        request.body.name,
        request.body.document,
      );
      if (!updated) throw notFound();
      return view(updated);
    },
  );

  app.delete(
    '/workflows/:id',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Delete a workflow and its runs',
        params: Id,
        response: { 204: NoContent, ...errorResponses(404) },
      },
    },
    async (request, reply) => {
      if (!(await store.delete(sessionOf(request).userId, request.params.id))) throw notFound();
      return reply.code(204).send(undefined);
    },
  );

  app.post(
    '/workflows/:id/enable',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Switch a workflow on',
        description:
          'Runs the save check again: the Services may have changed since the workflow was saved. ' +
          'Switching on makes the next poll a first poll. Switching on a workflow already on changes nothing.',
        params: Id,
        response: { 200: WorkflowView, ...errorResponses(404, 422) },
      },
    },
    async (request) => {
      const { userId } = sessionOf(request);
      const workflow = await store.get(userId, request.params.id);
      if (!workflow) throw notFound();
      assertRunnable(workflow.document);
      const enabled = await store.setEnabled(userId, workflow.id, true);
      if (!enabled) throw notFound();
      return view(enabled);
    },
  );

  app.post(
    '/workflows/:id/disable',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Switch a workflow off',
        params: Id,
        response: { 200: WorkflowView, ...errorResponses(404) },
      },
    },
    async (request) => {
      const disabled = await store.setEnabled(sessionOf(request).userId, request.params.id, false);
      if (!disabled) throw notFound();
      return view(disabled);
    },
  );
}
