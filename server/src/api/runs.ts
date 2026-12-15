// Run history: a workflow's runs, newest first, and one run with each step's status, outputs and error.
// Run states and failure codes: docs/architecture/workflow-model.md.
import type { FastifyInstance } from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { Type } from 'typebox';
import { FAILURE_CODES } from '../engine/run/index.ts';
import { Workflow } from '../engine/workflow/index.ts';
import type { RunDetail, RunHistory, RunSummary } from '../runs/history.ts';
import { sessionOf } from './auth.ts';
import { HttpError, errorResponses } from './errors.ts';

export interface RunDeps {
  history: RunHistory;
}

const Id = Type.String({ format: 'uuid' });
const Time = Type.String({ format: 'date-time' });
const OutputValue = Type.Union([Type.String(), Type.Number(), Type.Boolean()]);

const RunFailure = Type.Object(
  {
    code: Type.Enum(FAILURE_CODES, { description: 'Stable code, translated by the clients' }),
    node: Type.String({ description: '`trigger`, a `node_<n>`, or `condition`' }),
    message: Type.String({ description: 'English, never a token' }),
  },
  { additionalProperties: false },
);

const RunSummarySchema = Type.Object(
  {
    id: Id,
    workflowId: Id,
    status: Type.Enum(['waiting', 'running', 'succeeded', 'failed']),
    failure: Type.Union([RunFailure, Type.Null()]),
    startedAt: Time,
    finishedAt: Type.Union([Time, Type.Null()]),
  },
  { additionalProperties: false },
);

const RunStepSchema = Type.Object(
  {
    nodeId: Type.String(),
    status: Type.Enum(['running', 'succeeded', 'failed']),
    outputs: Type.Union([Type.Record(Type.String(), OutputValue), Type.Null()], {
      description: 'What the node published; for the trigger, the values that started the run',
    }),
    error: Type.Union([Type.String(), Type.Null()]),
    logs: Type.Array(Type.String()),
    startedAt: Time,
    finishedAt: Type.Union([Time, Type.Null()]),
  },
  { additionalProperties: false },
);

const RunDetailSchema = Type.Object(
  {
    ...RunSummarySchema.properties,
    document: Type.Unsafe<Workflow>({ $ref: 'Workflow#' }),
    steps: Type.Array(RunStepSchema),
  },
  { additionalProperties: false },
);

const DEFAULT_PAGE = 20;
const MAX_PAGE = 100;

export function runRoutes(fastify: FastifyInstance, { history }: RunDeps): void {
  const app = fastify.withTypeProvider<TypeBoxTypeProvider>();
  if (!app.getSchema('Workflow')) app.addSchema(Workflow);

  app.get(
    '/workflows/:id/runs',
    {
      schema: {
        tags: ['runs'],
        summary: 'The runs of one of the caller’s workflows, newest first',
        description:
          'Pass the `next` of a page as `before` to get the following one. ' +
          '`WORKFLOW_NOT_FOUND`: no such workflow, or another user’s.',
        params: Type.Object({ id: Id }),
        querystring: Type.Object(
          {
            before: Type.Optional(Id),
            limit: Type.Optional(
              Type.Integer({ minimum: 1, maximum: MAX_PAGE, default: DEFAULT_PAGE }),
            ),
          },
          { additionalProperties: false },
        ),
        response: {
          200: Type.Object(
            { runs: Type.Array(RunSummarySchema), next: Type.Union([Id, Type.Null()]) },
            { additionalProperties: false },
          ),
          ...errorResponses(404),
        },
      },
    },
    async (request) => {
      const { before, limit = DEFAULT_PAGE } = request.query;
      const page = await history.list(sessionOf(request).userId, request.params.id, {
        ...(before && { before }),
        limit,
      });
      if (!page) throw new HttpError(404, 'WORKFLOW_NOT_FOUND', `No workflow ${request.params.id}`);
      return { runs: page.runs.map(summaryJson), next: page.next };
    },
  );

  app.get(
    '/runs/:id',
    {
      schema: {
        tags: ['runs'],
        summary: 'One run of the caller’s workflows: the workflow it ran and each step',
        description: '`RUN_NOT_FOUND`: no such run, or one of another user’s workflows.',
        params: Type.Object({ id: Id }),
        response: { 200: RunDetailSchema, ...errorResponses(404) },
      },
    },
    async (request) => {
      const run = await history.find(sessionOf(request).userId, request.params.id);
      if (!run) throw new HttpError(404, 'RUN_NOT_FOUND', `No run ${request.params.id}`);
      return detailJson(run);
    },
  );
}

function summaryJson(run: RunSummary) {
  return {
    id: run.id,
    workflowId: run.workflowId,
    status: run.status,
    failure: run.failure,
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString() ?? null,
  };
}

function detailJson(run: RunDetail) {
  return {
    ...summaryJson(run),
    document: run.document,
    steps: run.steps.map((step) => ({
      nodeId: step.nodeId,
      status: step.status,
      outputs: step.outputs,
      error: step.error,
      logs: [...step.logs],
      startedAt: step.startedAt.toISOString(),
      finishedAt: step.finishedAt?.toISOString() ?? null,
    })),
  };
}
