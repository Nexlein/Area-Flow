// Builds the Fastify application without listening, so tests can use inject().
import Fastify, {
  type FastifyInstance,
  type FastifyRequest,
  type FastifyServerOptions,
} from 'fastify';
import { offlineMailer } from './accounts/mail.ts';
import { offlineAccountStore } from './accounts/store.ts';
import { accountRoutes, type AccountDeps } from './api/accounts.ts';
import { installAuth } from './api/auth.ts';
import { installErrorHandling } from './api/errors.ts';
import { aboutRoutes } from './api/about.ts';
import { healthRoutes } from './api/health.ts';
import { meRoutes } from './api/me.ts';
import { installOpenApi } from './api/openapi.ts';
import { subscriptionRoutes, type SubscriptionDeps } from './api/subscriptions.ts';
import type { Registry } from './engine/contract/index.ts';
import { offlineConnections } from './subscriptions/connections.ts';

/**
 * The server's logger: Fastify's request line without the query string, which carries the OAuth2 callback's `code`
 * and `state`. Nothing else the clients send goes in a URL.
 */
export const LOGGER = {
  serializers: {
    req: (request: FastifyRequest) => ({
      method: request.method,
      url: request.url.split('?', 1)[0],
      host: request.host,
      remoteAddress: request.ip,
    }),
  },
};

export interface AppOptions extends FastifyServerOptions {
  /** Built by server.ts from the shipped Services; tests pass their own. */
  registry: Registry;
  /** Left out (the OpenAPI script): no session exists and every account write fails. */
  accounts?: AccountDeps;
  /** Left out (the OpenAPI script): no Service account can be connected. */
  subscriptions?: SubscriptionDeps;
}

export async function buildApp({
  registry,
  accounts = { store: offlineAccountStore, sendMail: offlineMailer, webUrl: 'http://localhost' },
  subscriptions = { connections: offlineConnections, webUrl: 'http://localhost' },
  ...options
}: AppOptions): Promise<FastifyInstance> {
  const app = Fastify(options);

  // Hooks first: they shape every route registered after them
  installErrorHandling(app);
  installAuth(app, (tokenHash) => accounts.store.findSession(tokenHash, new Date()));
  await installOpenApi(app);

  healthRoutes(app);
  aboutRoutes(app, registry);
  accountRoutes(app, accounts);
  meRoutes(app, accounts.store);
  subscriptionRoutes(app, subscriptions, registry);

  return app;
}
