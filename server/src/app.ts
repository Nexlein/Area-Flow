// Builds the Fastify application without listening, so tests can use inject().
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { installAuth, type FindSession } from './api/auth.ts';
import { installErrorHandling } from './api/errors.ts';
import { aboutRoutes } from './api/about.ts';
import { healthRoutes } from './api/health.ts';
import { meRoutes } from './api/me.ts';
import { installOpenApi } from './api/openapi.ts';
import type { Registry } from './engine/contract/index.ts';

export interface AppOptions extends FastifyServerOptions {
  /** Built by server.ts from the shipped Services; tests pass their own. */
  registry: Registry;
  /** No sessions exist until #110 stores them. */
  findSession?: FindSession;
}

export async function buildApp({
  registry,
  findSession = () => Promise.resolve(null),
  ...options
}: AppOptions): Promise<FastifyInstance> {
  const app = Fastify(options);

  // Hooks first: they shape every route registered after them
  installErrorHandling(app);
  installAuth(app, findSession);
  await installOpenApi(app);

  healthRoutes(app);
  aboutRoutes(app, registry);
  meRoutes(app);

  return app;
}
