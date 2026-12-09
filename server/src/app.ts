// Builds the Fastify application without listening, so tests can use inject().
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { offlineMailer } from './accounts/mail.ts';
import { offlineAccountStore } from './accounts/store.ts';
import { accountRoutes, type AccountDeps } from './api/accounts.ts';
import { installAuth } from './api/auth.ts';
import { installErrorHandling } from './api/errors.ts';
import { healthRoutes } from './api/health.ts';
import { meRoutes } from './api/me.ts';
import { installOpenApi } from './api/openapi.ts';

export interface AppOptions extends FastifyServerOptions {
  /** Left out (the OpenAPI script): no session exists and every account write fails. */
  accounts?: AccountDeps;
}

export async function buildApp({
  accounts = { store: offlineAccountStore, sendMail: offlineMailer, webUrl: 'http://localhost' },
  ...options
}: AppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify(options);

  // Hooks first: they shape every route registered after them
  installErrorHandling(app);
  installAuth(app, (tokenHash) => accounts.store.findSession(tokenHash, new Date()));
  await installOpenApi(app);

  healthRoutes(app);
  accountRoutes(app, accounts);
  meRoutes(app, accounts.store);

  return app;
}
