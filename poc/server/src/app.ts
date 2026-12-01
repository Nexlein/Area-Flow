// HTTP API: routes with JSON schemas that validate requests, serialize responses and generate the OpenAPI description at /docs.
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyError } from 'fastify';
import type { PrismaClient } from './db.ts';
import type { Prisma } from './generated/client.ts';
import { registry, services, type NodeDef, type Params } from './nodes.ts';
import { validateWorkflow, type WorkflowInput } from './validate.ts';

const HIDDEN = '********';

const str = { type: 'string' } as const;
const int = { type: 'integer' } as const;
const errorList = {
  description: 'Every error found, with the path of the field it concerns',
  type: 'object',
  required: ['errors'],
  properties: {
    errors: {
      type: 'array',
      items: {
        type: 'object',
        required: ['path', 'message'],
        properties: { path: str, message: str },
      },
    },
  },
} as const;
const paramValues = {
  type: 'object',
  additionalProperties: { type: ['string', 'number'] },
} as const;
const nodeDef = {
  type: 'object',
  required: ['id', 'description', 'params', 'publishes'],
  properties: {
    id: str,
    description: str,
    params: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'type', 'description'],
        properties: {
          name: str,
          type: { type: 'string', enum: ['string', 'number', 'secret'] },
          description: str,
          min: { type: 'number' },
          pattern: str,
        },
      },
    },
    publishes: { type: 'array', items: str },
  },
} as const;
const about = {
  type: 'object',
  required: ['version', 'server', 'services'],
  properties: {
    version: int,
    server: { type: 'object', required: ['current_time'], properties: { current_time: int } },
    services: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'name', 'oauth2', 'actions', 'reactions'],
        properties: {
          id: str,
          name: str,
          oauth2: { type: 'boolean' },
          actions: { type: 'array', items: nodeDef },
          reactions: { type: 'array', items: nodeDef },
        },
      },
    },
  },
} as const;
const workflowInput = {
  type: 'object',
  required: ['name', 'nodes'],
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 100 },
    nodes: {
      type: 'array',
      minItems: 1,
      maxItems: 20,
      items: {
        type: 'object',
        required: ['type', 'params'],
        additionalProperties: false,
        properties: { type: str, params: paramValues },
      },
    },
  },
} as const;
const workflow = {
  type: 'object',
  required: ['id', 'name', 'enabled', 'created_at', 'nodes', 'runs'],
  properties: {
    id: int,
    name: str,
    enabled: { type: 'boolean' },
    created_at: { type: 'string', format: 'date-time' },
    nodes: {
      type: 'array',
      items: {
        type: 'object',
        required: ['position', 'type', 'params'],
        properties: { position: int, type: str, params: paramValues },
      },
    },
    runs: {
      description: 'The last five runs, newest first',
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'occurrence_id', 'status', 'started_at', 'results'],
        properties: {
          id: int,
          occurrence_id: str,
          status: { type: 'string', enum: ['success', 'failed'] },
          started_at: { type: 'string', format: 'date-time' },
          results: {
            type: 'array',
            items: {
              type: 'object',
              required: ['position', 'type', 'status', 'output'],
              properties: {
                position: int,
                type: str,
                status: str,
                output: { type: ['string', 'null'] },
              },
            },
          },
        },
      },
    },
  },
} as const;
const byId = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1, maximum: 2147483647 } },
} as const;

const withNodesAndRuns = {
  nodes: { orderBy: { position: 'asc' } },
  runs: {
    take: 5,
    orderBy: { id: 'desc' },
    include: {
      results: {
        orderBy: { id: 'asc' },
        include: { node: { select: { position: true, type: true } } },
      },
    },
  },
} as const;

type LoadedWorkflow = Prisma.WorkflowGetPayload<{ include: typeof withNodesAndRuns }>;

// Secret parameters stay on the server: clients only see that one is set.
function publicParams(type: string, params: unknown): Params {
  const def = registry.get(type);
  return Object.fromEntries(
    Object.entries(params as Params).map(([name, value]) => [
      name,
      def?.params.find((p) => p.name === name)?.type === 'secret' ? HIDDEN : value,
    ]),
  );
}

function toPublic(w: LoadedWorkflow) {
  return {
    id: w.id,
    name: w.name,
    enabled: w.enabled,
    created_at: w.createdAt,
    nodes: w.nodes.map((n) => ({
      position: n.position,
      type: n.type,
      params: publicParams(n.type, n.params),
    })),
    runs: w.runs.map((r) => ({
      id: r.id,
      occurrence_id: r.occurrenceId,
      status: r.status,
      started_at: r.startedAt,
      results: r.results.map((x) => ({
        position: x.node.position,
        type: x.node.type,
        status: x.status,
        output: x.output,
      })),
    })),
  };
}

const describe = ({ id, description, params, publishes }: NodeDef) => ({
  id,
  description,
  params,
  publishes,
});

export async function buildApp(prisma: PrismaClient, corsOrigins: string[]) {
  const app = Fastify({ logger: true, ajv: { customOptions: { allowUnionTypes: true } } });

  await app.register(cors, { origin: corsOrigins, methods: ['GET', 'POST', 'PATCH', 'DELETE'] });
  await app.register(swagger, {
    openapi: { openapi: '3.1.0', info: { title: 'Area-Flow stack POC', version: '0.1.0' } },
  });
  await app.register(swaggerUi, { routePrefix: '/docs' });

  // One error format for every 4xx, schema errors included.
  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error.validation) {
      const errors = error.validation.map((v) => ({
        path:
          v.instancePath.replace(/^\//, '').replaceAll('/', '.') ||
          error.validationContext ||
          'request',
        message: v.message ?? 'Invalid',
      }));
      return reply.status(400).send({ errors });
    }
    request.log.error(error);
    const status = error.statusCode && error.statusCode < 500 ? error.statusCode : 500;
    return reply
      .status(status)
      .send({ errors: [{ path: '', message: status < 500 ? error.message : 'Internal error' }] });
  });

  app.get(
    '/about.json',
    {
      schema: { summary: 'Catalogue of Services, Actions and REActions', response: { 200: about } },
    },
    async () => ({
      version: 1,
      server: { current_time: Math.floor(Date.now() / 1000) },
      services: services.map((s) => ({
        id: s.id,
        name: s.name,
        oauth2: s.oauth2,
        actions: s.nodes.filter((n) => n.kind === 'action').map(describe),
        reactions: s.nodes.filter((n) => n.kind === 'reaction').map(describe),
      })),
    }),
  );

  app.get(
    '/workflows',
    {
      schema: {
        tags: ['workflows'],
        summary: 'List workflows with their last runs',
        response: { 200: { type: 'array', items: workflow } },
      },
    },
    async () => {
      const list = await prisma.workflow.findMany({
        orderBy: { id: 'asc' },
        include: withNodesAndRuns,
      });
      return list.map(toPublic);
    },
  );

  app.post<{ Body: WorkflowInput }>(
    '/workflows',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Create a workflow: node 0 is the trigger, the others are reactions in order',
        body: workflowInput,
        response: { 201: workflow, 400: errorList },
      },
    },
    async (request, reply) => {
      const errors = validateWorkflow(request.body);
      if (errors.length) return reply.status(400).send({ errors });
      const created = await prisma.workflow.create({
        data: {
          name: request.body.name,
          nodes: {
            create: request.body.nodes.map((n, position) => ({
              position,
              type: n.type,
              params: n.params,
            })),
          },
        },
        include: withNodesAndRuns,
      });
      return reply.status(201).send(toPublic(created));
    },
  );

  app.patch<{ Params: { id: number }; Body: { enabled: boolean } }>(
    '/workflows/:id',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Enable or disable a workflow',
        params: byId,
        body: {
          type: 'object',
          required: ['enabled'],
          additionalProperties: false,
          properties: { enabled: { type: 'boolean' } },
        },
        response: { 200: workflow, 400: errorList, 404: errorList },
      },
    },
    async (request, reply) => {
      const { count } = await prisma.workflow.updateMany({
        where: { id: request.params.id },
        data: { enabled: request.body.enabled },
      });
      if (!count)
        return reply.status(404).send({ errors: [{ path: 'id', message: 'No such workflow' }] });
      return toPublic(
        await prisma.workflow.findUniqueOrThrow({
          where: { id: request.params.id },
          include: withNodesAndRuns,
        }),
      );
    },
  );

  app.delete<{ Params: { id: number } }>(
    '/workflows/:id',
    {
      schema: {
        tags: ['workflows'],
        summary: 'Delete a workflow, its runs and its hook state',
        params: byId,
        response: { 204: { type: 'null', description: 'Deleted' }, 400: errorList, 404: errorList },
      },
    },
    async (request, reply) => {
      const { count } = await prisma.workflow.deleteMany({ where: { id: request.params.id } });
      if (!count)
        return reply.status(404).send({ errors: [{ path: 'id', message: 'No such workflow' }] });
      return reply.status(204).send();
    },
  );

  return app;
}
