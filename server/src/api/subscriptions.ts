// Service accounts: list them, connect one with OAuth2 (start, then complete with the callback) and disconnect it.
// Flow and lifecycle: docs/architecture/auth.md, "Service accounts".
import type { FastifyInstance } from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { Type } from 'typebox';
import { NAME, type Registry } from '../engine/contract/index.ts';
import {
  isOAuth2Service,
  type ConnectionFailure,
  type Connections,
  type OAuth2Service,
} from '../subscriptions/connections.ts';
import { sessionOf } from './auth.ts';
import { HttpError, errorResponses } from './errors.ts';

export interface SubscriptionDeps {
  connections: Connections;
}

/** How the callback answers each failure: its status, the code the web client shows, and why. */
const FAILURES: Record<ConnectionFailure, [status: number, code: string, message: string]> = {
  state_invalid: [400, 'STATE_INVALID', 'Unknown, used or expired link; connect again'],
  access_denied: [400, 'ACCESS_DENIED', 'The consent was refused on the Service'],
  connection_failed: [502, 'CONNECTION_FAILED', 'The Service refused the connection'],
};

const ServiceParams = Type.Object({
  service: Type.String({ pattern: NAME.source, maxLength: 64 }),
});

const Subscription = Type.Object(
  {
    service: Type.String({ description: 'Service id, as in about.json' }),
    scopes: Type.Array(Type.String(), { description: 'What the user granted' }),
    connectedAt: Type.String({ format: 'date-time' }),
  },
  { additionalProperties: false },
);

// `type: 'null'` makes the OpenAPI list no content; see accounts.ts
const NoContent = Type.Unsafe<undefined>({ type: 'null', description: 'No body' });

export function subscriptionRoutes(
  fastify: FastifyInstance,
  { connections }: SubscriptionDeps,
  registry: Registry,
): void {
  const app = fastify.withTypeProvider<TypeBoxTypeProvider>();

  /** The OAuth2 Service named in the path, or 404; 409 for a Service that needs no account. */
  const oauth2Service = (id: string): OAuth2Service => {
    const service = registry.services().find((candidate) => candidate.id === id);
    if (!service) throw new HttpError(404, 'SERVICE_NOT_FOUND', `No Service ${id}`);
    if (!isOAuth2Service(service)) {
      throw new HttpError(409, 'NO_ACCOUNT_NEEDED', `${id} needs no account`);
    }
    return service;
  };

  app.get(
    '/subscriptions',
    {
      schema: {
        tags: ['services'],
        summary: 'The Services the caller has connected an account on',
        response: { 200: Type.Array(Subscription) },
      },
    },
    async (request) =>
      (await connections.list(sessionOf(request).userId)).map((connected) => ({
        service: connected.serviceId,
        scopes: connected.scopes,
        connectedAt: connected.connectedAt.toISOString(),
      })),
  );

  app.post(
    '/services/:service/connect',
    {
      schema: {
        tags: ['services'],
        summary: 'Start connecting an account: the URL of the provider’s consent page',
        description:
          'Open `url` in the browser. The provider then sends the user to the web client’s ' +
          '`/services/{service}/callback` page, which posts what it received to the route of the same path. ' +
          'Valid 10 minutes, and replaces any earlier link for this Service; connecting again replaces the ' +
          'account’s tokens. `SERVICE_NOT_FOUND`: no such Service. `NO_ACCOUNT_NEEDED`: the Service needs none.',
        params: ServiceParams,
        response: {
          200: Type.Object(
            { url: Type.String({ format: 'uri' }) },
            { additionalProperties: false },
          ),
          ...errorResponses(404, 409),
        },
      },
    },
    async (request) => {
      const service = oauth2Service(request.params.service);
      const url = await connections.start(sessionOf(request).userId, service);
      return { url: url.href };
    },
  );

  app.post(
    '/services/:service/callback',
    {
      // Signed in, unlike a redirect from the provider: only the user who started the connection completes it
      schema: {
        tags: ['services'],
        summary:
          'Complete a connection with what the provider sent to the web client’s callback page',
        description:
          'Post the `state` and the `code` or `error` of the callback page’s query. `STATE_INVALID`: unknown, ' +
          'used, expired, or started by another user. `ACCESS_DENIED`: the user refused the consent. ' +
          '`CONNECTION_FAILED`: the provider sent another error or no code, or refused the code. ' +
          '`SERVICE_NOT_FOUND`, `NO_ACCOUNT_NEEDED` as for connect; the `state` is then kept.',
        params: ServiceParams,
        body: Type.Object(
          {
            state: Type.String({ minLength: 1, maxLength: 512 }),
            code: Type.Optional(Type.String({ minLength: 1, maxLength: 2048 })),
            error: Type.Optional(Type.String({ maxLength: 256 })),
          },
          { additionalProperties: false },
        ),
        response: { 204: NoContent, ...errorResponses(400, 404, 409, 502) },
      },
    },
    async (request, reply) => {
      const service = oauth2Service(request.params.service);
      const failure = await connections.complete(sessionOf(request).userId, service, request.body);
      if (failure) throw new HttpError(...FAILURES[failure]);
      return reply.code(204).send(undefined);
    },
  );

  app.delete(
    '/subscriptions/:service',
    {
      schema: {
        tags: ['services'],
        summary:
          'Disconnect the account: its tokens are deleted, and revoked at the provider if it allows',
        description:
          'Workflows using the Service then fail with `not_connected` until it is connected again. ' +
          '`NOT_CONNECTED`: the caller has no account on it; `SERVICE_NOT_FOUND`, `NO_ACCOUNT_NEEDED` as for connect.',
        params: ServiceParams,
        response: { 204: NoContent, ...errorResponses(404, 409) },
      },
    },
    async (request, reply) => {
      const service = oauth2Service(request.params.service);
      if (!(await connections.disconnect(sessionOf(request).userId, service))) {
        throw new HttpError(404, 'NOT_CONNECTED', `No ${service.id} account is connected`);
      }
      return reply.code(204).send(undefined);
    },
  );
}
