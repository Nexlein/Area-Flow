// Example endpoint to copy: the caller's account.
import type { FastifyInstance } from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { Type } from 'typebox';
import type { AccountStore } from '../accounts/store.ts';
import { sessionOf } from './auth.ts';
import { HttpError } from './errors.ts';

const Me = Type.Object(
  { id: Type.String(), email: Type.String({ format: 'email' }) },
  { additionalProperties: false },
);

export function meRoutes(fastify: FastifyInstance, store: AccountStore): void {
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
    async (request) => {
      const account = await store.findById(sessionOf(request).userId);
      // Deleting an account deletes its sessions, so only a deletion racing this request lands here
      if (!account) throw new HttpError(401, 'UNAUTHENTICATED', 'The account no longer exists');
      return { id: account.id, email: account.email };
    },
  );
}
