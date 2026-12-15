// Bearer session guard: every route is protected unless it sets `config: { public: true }`.
import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { ApiErrorRef, HttpError } from './errors.ts';
import { isDocsRoute } from './openapi.ts';

export interface Session {
  /** The token's hash: logout deletes the session by it. */
  id: string;
  userId: string;
}

/** Finds an unexpired session by token hash. */
export type FindSession = (tokenHash: string) => Promise<Session | null>;

/** A session or confirmation token: 256 random bits, URL-safe. */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

declare module 'fastify' {
  interface FastifyContextConfig {
    public?: boolean;
  }
  interface FastifyRequest {
    session: Session | null;
  }
}

/** Only the hash is stored, so a database leak gives no usable token. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** The caller of a protected route. */
export function sessionOf(request: FastifyRequest): Session {
  if (!request.session) throw unauthenticated();
  return request.session;
}

/** Call on the root instance after `installLimits`, before any route. */
export function installAuth(app: FastifyInstance, findSession: FindSession): void {
  app.decorateRequest('session', null);

  app.addHook('onRoute', (route) => {
    if (route.config?.public || isDocsRoute(route.url)) return;

    // Documented from the same place it is enforced
    route.schema = {
      ...route.schema,
      security: [{ bearerAuth: [] }],
      response: { ...(route.schema?.response as object), 401: ApiErrorRef },
    };

    const guard = async (request: FastifyRequest): Promise<void> => {
      const match = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '');
      const session = match?.[1] ? await findSession(hashToken(match[1])) : null;
      if (!session) throw unauthenticated();
      request.session = session;
    };
    // onRequest: before the body is parsed, so an anonymous caller learns nothing from validation. Last: after the
    // request limit, so a caller guessing tokens is counted before any session lookup
    route.onRequest = [...[route.onRequest ?? []].flat(), guard];
  });
}

function unauthenticated(): HttpError {
  return new HttpError(401, 'UNAUTHENTICATED', 'A valid bearer session is required');
}
