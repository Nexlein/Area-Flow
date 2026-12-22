// Workflow management: create, read, list, edit, delete, enable and disable the caller's workflows. A workflow that
// cannot run is refused at save, with every problem at once. Rules: docs/architecture/workflow-model.md.
import type { FastifyInstance } from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { Type } from 'typebox';
import type { Registry } from '../engine/contract/index.ts';
import { checkWorkflow, isStorable, Workflow } from '../engine/workflow/index.ts';
import type { StoredWorkflow, WorkflowStore } from '../workflows/store.ts';
import { sessionOf } from './auth.ts';
import { HttpError, errorResponses } from './errors.ts';

export interface WorkflowDeps {
  store: WorkflowStore;
}

/** One `components.schemas.Workflow` instead of a copy per route. */
const WorkflowRef = Type.Unsafe<Workflow>({ $ref: 'Workflow#' });

const Params = Type.Object({ id: Type.String({ format: 'uuid' }) });

/** What the list shows; a name is text with at least one visible character. */
const Name = Type.String({ minLength: 1, maxLength: 100, pattern: '\\S' });

const summary = {
  id: Type.String({ format: 'uuid' }),
  name: Name,
  enabled: Type.Boolean({ description: 'Only an enabled workflow is polled and run' }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
};
/** A row of the list: the summary, and which node types it links, so a client can show its Services. */
const WorkflowListItem = Type.Object(
  {
    ...summary,
    trigger: Type.String({ description: 'The trigger’s node type, e.g. `github.new_issue`' }),
    reactions: Type.Array(Type.String(), {
      description:
        'The REAction node types, each once, in run order: the steps, then the condition’s `then`, then its `else`',
    }),
  },
  { additionalProperties: false },
);
const WorkflowDetail = Type.Object(
  { ...summary, document: WorkflowRef },
  { additionalProperties: false },
);

const WorkflowBody = Type.Object(
  { name: Name, document: WorkflowRef },
  { additionalProperties: false },
);

const INVALID_DESCRIPTION =
  '`WORKFLOW_INVALID` (422): the workflow cannot run. `fields` maps every faulty place (`name`, `trigger.type`, ' +
  '`steps.0.params.message`, `condition.left`…) to a code to translate: `unknown_node_type`, `wrong_node_kind`, ' +
  '`param_required`, `unknown_param`, `invalid_param_type`, `invalid_choice`, `invalid_text`, `key_path_unclosed`, ' +
  '`key_path_malformed`, `key_path_in_trigger`, `key_type_mismatch`, `unknown_node`, `node_not_earlier`, ' +
  '`unknown_key`, `invalid_node_id`, `duplicate_node_id`, `operator_not_for_type`, `right_type_mismatch`, ' +
  '`no_reaction`, `empty_condition`, or the code a node type gives its own check (e.g. `out_of_range`). ' +
  'A body of the wrong shape (an unknown field, a second condition, a nested one…) is `VALIDATION_FAILED` (400).';

const NOT_FOUND_DESCRIPTION =
  '`WORKFLOW_NOT_FOUND`: no workflow with this id belongs to the caller.';

// `type: 'null'` makes the OpenAPI list no content; see accounts.ts
const NoContent = Type.Unsafe<undefined>({ type: 'null', description: 'No body' });

const shown = (workflow: StoredWorkflow) => ({
  id: workflow.id,
  name: workflow.name,
  enabled: workflow.enabled,
  createdAt: workflow.createdAt.toISOString(),
  updatedAt: workflow.updatedAt.toISOString(),
});
const listed = (workflow: StoredWorkflow) => {
  const { trigger, steps, condition } = workflow.document;
  const nodes = [...steps, ...(condition?.then ?? []), ...(condition?.else ?? [])];
  return {
    ...shown(workflow),
    trigger: trigger.type,
    reactions: [...new Set(nodes.map((node) => node.type))],
  };
};
const shownWithDocument = (workflow: StoredWorkflow) => ({
  ...shown(workflow),
  document: workflow.document,
});

export function workflowRoutes(
  fastify: FastifyInstance,
  { store }: WorkflowDeps,
  registry: Registry,
): void {
  fastify.addSchema(Workflow);
  const app = fastify.withTypeProvider<TypeBoxTypeProvider>();

  /** Refuses a workflow that cannot run, with every problem found. */
  const refuseInvalid = (name: string | null, document: Workflow): void => {
    const fields = checkWorkflow(registry, document);
    if (name !== null && !isStorable(name)) fields['name'] = 'invalid_text';
    if (Object.keys(fields).length > 0) {
      throw new HttpError(422, 'WORKFLOW_INVALID', 'The workflow cannot run', fields);
    }
  };

  const found = (workflow: StoredWorkflow | null): StoredWorkflow => {
    if (!workflow) throw new HttpError(404, 'WORKFLOW_NOT_FOUND', 'No such workflow');
    return workflow;
  };

  app.get(
    '/workflows',
    {
      schema: {
        tags: ['workflows'],
        summary: 'The caller’s workflows, newest first, without their documents',
        description:
          'Each row names its trigger and REAction node types, so a client can show which Services it links without loading its document.',
        response: { 200: Type.Array(WorkflowListItem) },
      },
    },
    async (request) => (await store.list(sessionOf(request).userId)).map(listed),
  );

  app.post(
    '/workflows',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Create a workflow, disabled',
        description:
          'Saved only if it can run: the structure, every node type, parameter and key path are checked against ' +
          'the Services the server offers. ' +
          INVALID_DESCRIPTION,
        body: WorkflowBody,
        response: { 201: WorkflowDetail, ...errorResponses(422) },
      },
    },
    async (request, reply) => {
      const { name, document } = request.body;
      refuseInvalid(name, document);
      const created = await store.create(sessionOf(request).userId, name, document);
      return reply.code(201).send(shownWithDocument(created));
    },
  );

  app.get(
    '/workflows/:id',
    {
      schema: {
        tags: ['workflows'],
        summary: 'One workflow with its document',
        description: NOT_FOUND_DESCRIPTION,
        params: Params,
        response: { 200: WorkflowDetail, ...errorResponses(404) },
      },
    },
    async (request) =>
      shownWithDocument(found(await store.find(sessionOf(request).userId, request.params.id))),
  );

  app.put(
    '/workflows/:id',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Replace a workflow’s name and document',
        description:
          'Checked as at creation, whether the workflow is enabled or not; it stays as it is. Editing the trigger ' +
          'makes the next poll a first poll, so nothing fires for what happened before. A run in progress ' +
          'finishes on its own copy of the old document. ' +
          NOT_FOUND_DESCRIPTION +
          ' ' +
          INVALID_DESCRIPTION,
        params: Params,
        body: WorkflowBody,
        response: { 200: WorkflowDetail, ...errorResponses(404, 422) },
      },
    },
    async (request) => {
      const { name, document } = request.body;
      refuseInvalid(name, document);
      const { userId } = sessionOf(request);
      return shownWithDocument(
        found(await store.update(userId, request.params.id, name, document)),
      );
    },
  );

  app.delete(
    '/workflows/:id',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Delete a workflow with its runs',
        description: NOT_FOUND_DESCRIPTION,
        params: Params,
        response: { 204: NoContent, ...errorResponses(404) },
      },
    },
    async (request, reply) => {
      if (!(await store.remove(sessionOf(request).userId, request.params.id))) found(null);
      return reply.code(204).send(undefined);
    },
  );

  app.post(
    '/workflows/:id/enable',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Enable a workflow: the hooks start polling its trigger',
        description:
          'Checked again, because the server’s Services may have changed since it was saved. The first poll fires ' +
          'nothing: events from while it was off are skipped. Enabling an enabled workflow changes nothing. ' +
          NOT_FOUND_DESCRIPTION +
          ' ' +
          INVALID_DESCRIPTION,
        params: Params,
        response: { 200: WorkflowDetail, ...errorResponses(404, 422) },
      },
    },
    async (request) => {
      const { userId } = sessionOf(request);
      const workflow = found(await store.find(userId, request.params.id));
      if (!workflow.enabled) refuseInvalid(null, workflow.document);
      return shownWithDocument(found(await store.setEnabled(userId, workflow.id, true)));
    },
  );

  app.post(
    '/workflows/:id/disable',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Disable a workflow: nothing is polled or started; a run in progress finishes',
        description: `Disabling a disabled workflow changes nothing. ${NOT_FOUND_DESCRIPTION}`,
        params: Params,
        response: { 200: WorkflowDetail, ...errorResponses(404) },
      },
    },
    async (request) =>
      shownWithDocument(
        found(await store.setEnabled(sessionOf(request).userId, request.params.id, false)),
      ),
  );
}
