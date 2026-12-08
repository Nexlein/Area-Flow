// Builds the Fastify application without listening, so tests can use inject().
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { installAuth, type FindSession } from './api/auth.ts';
import { installErrorHandling } from './api/errors.ts';
import { healthRoutes } from './api/health.ts';
import { meRoutes } from './api/me.ts';
import { installOpenApi } from './api/openapi.ts';

export interface AppOptions extends FastifyServerOptions {
  /** No sessions exist until #110 stores them. */
  findSession?: FindSession;
}

export async function buildApp({
  findSession = () => Promise.resolve(null),
  ...options
}: AppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify(options);

  // Hooks first: they shape every route registered after them
  installErrorHandling(app);
  installAuth(app, findSession);
  await installOpenApi(app);

  healthRoutes(app);
  meRoutes(app);

  return app;
}
