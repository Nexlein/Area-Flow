// Example endpoint to copy: the caller's session. #110 adds the user's profile.
import type { FastifyInstance } from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { Type } from 'typebox';
import { sessionOf } from './auth.ts';

const Me = Type.Object({ userId: Type.String() }, { additionalProperties: false });

export function meRoutes(fastify: FastifyInstance): void {
  const app = fastify.withTypeProvider<TypeBoxTypeProvider>();

  // Protected by default: 401, 500 and the bearer scheme are added to the schema
  app.get(
    '/me',
    {
      schema: {
        tags: ['accounts'],
        summary: 'Who is calling',
        response: { 200: Me },
      },
    },
    (request) => ({ userId: sessionOf(request).userId }),
  );
}
