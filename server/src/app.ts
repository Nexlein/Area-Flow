// Builds the Fastify application without listening, so tests can use inject().
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { offlineMailer } from './accounts/mail.ts';
import { offlineAccountStore } from './accounts/store.ts';
import { accountRoutes, type AccountDeps } from './api/accounts.ts';
import { installAuth } from './api/auth.ts';
import { installErrorHandling } from './api/errors.ts';
import { installLimits } from './api/limits.ts';
import { aboutRoutes } from './api/about.ts';
import { healthRoutes } from './api/health.ts';
import { meRoutes } from './api/me.ts';
import { runRoutes, type RunDeps } from './api/runs.ts';
import { installOpenApi } from './api/openapi.ts';
import { subscriptionRoutes, type SubscriptionDeps } from './api/subscriptions.ts';
import { workflowRoutes, type WorkflowDeps } from './api/workflows.ts';
import type { Registry } from './engine/contract/index.ts';
import { offlineRunHistory } from './runs/history.ts';
import { offlineConnections } from './subscriptions/connections.ts';
import { offlineWorkflowStore } from './workflows/store.ts';

export interface AppOptions extends FastifyServerOptions {
  /** Built by server.ts from the shipped Services; tests pass their own. */
  registry: Registry;
  /** Left out (the OpenAPI script): no session exists and every account write fails. */
  accounts?: AccountDeps;
  /** Left out (the OpenAPI script): no Service account can be connected. */
  subscriptions?: SubscriptionDeps;
  /** Left out (the OpenAPI script): no workflow can be read or saved. */
  workflows?: WorkflowDeps;
  /** Left out (the OpenAPI script): every run read fails. */
  runs?: RunDeps;
}

export async function buildApp({
  registry,
  accounts = { store: offlineAccountStore, sendMail: offlineMailer, webUrl: 'http://localhost' },
  subscriptions = { connections: offlineConnections },
  workflows = { store: offlineWorkflowStore },
  runs = { history: offlineRunHistory },
  ...options
}: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    // Fastify's default strips an unknown field: a workflow saved that way is not the one the user sent. A request
    // outside its schema is refused instead. (Types are still coerced for the query string, where all is text.)
    ajv: { customOptions: { removeAdditional: false, allowUnionTypes: true } },
    ...options,
  });

  // Hooks first: they shape every route registered after them
  installErrorHandling(app);
  await installLimits(app);
  installAuth(app, (tokenHash) => accounts.store.findSession(tokenHash, new Date()));
  await installOpenApi(app);

  healthRoutes(app);
  aboutRoutes(app, registry);
  accountRoutes(app, accounts);
  meRoutes(app, accounts.store);
  subscriptionRoutes(app, subscriptions, registry);
  workflowRoutes(app, workflows, registry);
  runRoutes(app, runs);

  return app;
}
