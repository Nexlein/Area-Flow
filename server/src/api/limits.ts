// Request limits per client address: a wide one on every route, a tight one on the account routes. Choices: docs/architecture/auth.md.
import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance } from 'fastify';
import { ApiErrorRef, HttpError } from './errors.ts';

const MINUTE = 60_000;

/** Every route: far above what one person clicking in a client sends. */
export const GLOBAL_LIMIT = { max: 300, timeWindow: MINUTE };

/** Register, confirm and login, each counted apart: bounds online password guessing and link token guessing. */
export const AUTH_LIMIT = { max: 10, timeWindow: MINUTE };

/** Call on the root instance before `installAuth` and any route: only routes declared after it are limited. */
export async function installLimits(app: FastifyInstance): Promise<void> {
  // Any route can answer 429 (the error handler refuses an undeclared status)
  app.addHook('onRoute', (route) => {
    route.schema = {
      ...route.schema,
      response: { ...(route.schema?.response as object), 429: ApiErrorRef },
    };
  });

  // In memory: counters reset with the server, enough for one instance. The window ends by itself, so nobody is locked out
  await app.register(rateLimit, {
    ...GLOBAL_LIMIT,
    errorResponseBuilder: (_request, context) =>
      new HttpError(429, 'RATE_LIMITED', `Too many requests, retry in ${context.after}`),
  });
}
