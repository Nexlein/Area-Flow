// Builds the Fastify application without listening, so tests can use inject().
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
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
import { workflowRoutes } from './api/workflows.ts';
import type { Registry } from './engine/contract/index.ts';
import { offlineConnections } from './subscriptions/connections.ts';
import { offlineWorkflowStore, type WorkflowStore } from './workflows/store.ts';

export interface AppOptions extends FastifyServerOptions {
  /** Built by server.ts from the shipped Services; tests pass their own. */
  registry: Registry;
  /** Left out (the OpenAPI script): no session exists and every account write fails. */
  accounts?: AccountDeps;
  /** Left out (the OpenAPI script): no Service account can be connected. */
  subscriptions?: SubscriptionDeps;
  /** Left out (the OpenAPI script): every workflow call fails. */
  workflows?: WorkflowStore;
}

export async function buildApp({
  registry,
  accounts = { store: offlineAccountStore, sendMail: offlineMailer, webUrl: 'http://localhost' },
  subscriptions = { connections: offlineConnections },
  workflows = offlineWorkflowStore,
  ...options
}: AppOptions): Promise<FastifyInstance> {
  // Fastify's validator deletes a field the schema forbids and goes on: a workflow with a second condition would be saved
  // without it. Refused instead, as `additionalProperties: false` says. It also converts types by default (`5` into
  // `"5"` for a `string | number | boolean` union): a stored number must stay a number
  const app = Fastify({
    ajv: { customOptions: { removeAdditional: false, coerceTypes: false } },
    ...options,
  });

  // Hooks first: they shape every route registered after them
  installErrorHandling(app);
  installAuth(app, (tokenHash) => accounts.store.findSession(tokenHash, new Date()));
  await installOpenApi(app);

  healthRoutes(app);
  aboutRoutes(app, registry);
  accountRoutes(app, accounts);
  meRoutes(app, accounts.store);
  subscriptionRoutes(app, subscriptions, registry);
  workflowRoutes(app, { store: workflows, registry });

  return app;
}
