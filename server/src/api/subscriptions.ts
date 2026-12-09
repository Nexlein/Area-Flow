// Service accounts: list them, connect one with OAuth2 (start, then the provider's callback) and disconnect it.
// Flow and lifecycle: docs/architecture/auth.md, "Service accounts".
import type { FastifyInstance } from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { Type } from 'typebox';
import { NAME, type Registry } from '../engine/contract/index.ts';
import type { Connections, OAuth2Service } from '../subscriptions/connections.ts';
import { sessionOf } from './auth.ts';
import { HttpError, errorResponses } from './errors.ts';

export interface SubscriptionDeps {
  connections: Connections;
  /** The web client's address: the callback sends the user back to its Services page. */
  webUrl: string;
}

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
  { connections, webUrl }: SubscriptionDeps,
  registry: Registry,
): void {
  const app = fastify.withTypeProvider<TypeBoxTypeProvider>();

  /** The OAuth2 Service named in the path, or 404; 409 for a Service that needs no account. */
  const oauth2Service = (id: string): OAuth2Service => {
    const service = registry.services().find((candidate) => candidate.id === id);
    if (!service) throw new HttpError(404, 'SERVICE_NOT_FOUND', `No Service ${id}`);
    if (service.auth.kind !== 'oauth2') {
      throw new HttpError(409, 'NO_ACCOUNT_NEEDED', `${id} needs no account`);
    }
    return service as OAuth2Service;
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
          'Open `url` in the browser. The provider then sends the user to `/services/{service}/callback`, which ' +
          'redirects to the web client. Valid 10 minutes; connecting again replaces the account’s tokens.',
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

  app.get(
    '/services/:service/callback',
    {
      // The provider sends the browser here, with no bearer session: the state stored at connect names the user
      config: { public: true },
      schema: {
        tags: ['services'],
        summary: 'Where the provider sends the user back; redirects to the web client',
        description:
          'Redirects to `WEB_URL/services?connected={service}`, or on failure to ' +
          '`WEB_URL/services?service={service}&error={code}` where `code` is `access_denied` (the user refused), ' +
          '`state_invalid` (unknown, used or expired link: connect again) or `connection_failed` (the provider ' +
          'refused the code).',
        params: ServiceParams,
        // Providers may add their own parameters (`scope`, `iss`…); only these three are read
        querystring: Type.Object({
          state: Type.Optional(Type.String({ maxLength: 512 })),
          code: Type.Optional(Type.String({ maxLength: 2048 })),
          error: Type.Optional(Type.String({ maxLength: 256 })),
        }),
        response: {
          302: Type.Unsafe<undefined>({ type: 'null', description: 'To the web client' }),
          ...errorResponses(404, 409),
        },
      },
    },
    async (request, reply) => {
      const service = oauth2Service(request.params.service);
      const failure = await connections.complete(service, request.query);
      const back = new URL('/services', webUrl);
      if (failure) {
        back.searchParams.set('service', service.id);
        back.searchParams.set('error', failure);
      } else {
        back.searchParams.set('connected', service.id);
      }
      return reply.redirect(back.href, 302);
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
          'Workflows using the Service then fail with `not_connected` until it is connected again.',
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
