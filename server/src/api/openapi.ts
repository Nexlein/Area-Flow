// Generates the OpenAPI description from the route schemas and serves it with a browsable UI.
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { FastifyInstance } from 'fastify';
import { ApiErrorRef } from './errors.ts';

/** UI at /docs, JSON at /docs/json. Public. */
export const DOCS_PATH = '/docs';

/** `/docs` and what is under it; not `/docs-export` or any other route that merely starts with the same letters. */
export function isDocsRoute(url: string): boolean {
  return url === DOCS_PATH || url.startsWith(`${DOCS_PATH}/`);
}

/** Call on the root instance after the auth and error hooks, before any route. */
export async function installOpenApi(app: FastifyInstance): Promise<void> {
  // Every route can fail with 500, and with 400 once it validates input
  app.addHook('onRoute', (route) => {
    if (isDocsRoute(route.url)) return;
    const validates = ['body', 'querystring', 'params', 'headers'].some(
      (part) => route.schema?.[part as keyof typeof route.schema] !== undefined,
    );
    route.schema = {
      ...route.schema,
      response: {
        ...(route.schema?.response as object),
        ...(validates && { 400: ApiErrorRef }),
        500: ApiErrorRef,
      },
    };
  });

  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Area-Flow API',
        version: '0.1.0',
        description:
          'Errors share the ApiError shape. Protected routes need `Authorization: Bearer <token>`.',
      },
      components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } },
    },
    // Shared schemas keep their $id as their component name
    refResolver: {
      buildLocalReference: (json, _baseUri, _fragment, i) =>
        typeof json.$id === 'string' ? json.$id : `def-${i}`,
    },
  });
  await app.register(swaggerUi, { routePrefix: DOCS_PATH });
}
