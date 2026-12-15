// Local accounts: registration, email confirmation, login and logout. Choices: docs/architecture/auth.md.
import type { FastifyInstance } from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { Type } from 'typebox';
import type { SendMail } from '../accounts/mail.ts';
import { DECOY_HASH, hashPassword, verifyPassword } from '../accounts/passwords.ts';
import type { AccountStore } from '../accounts/store.ts';
import { hashToken, newToken, sessionOf } from './auth.ts';
import { HttpError, errorResponses } from './errors.ts';
import { AUTH_LIMIT } from './limits.ts';

export interface AccountDeps {
  store: AccountStore;
  sendMail: SendMail;
  /** The web client's address: the confirmation link opens its /confirm page. */
  webUrl: string;
}

const HOUR = 3_600_000;
export const CONFIRMATION_LIFETIME_MS = 24 * HOUR;
export const SESSION_LIFETIME_MS = 7 * 24 * HOUR;

const Email = Type.String({ format: 'email', maxLength: 254 });
// NIST SP 800-63B: a minimum length, no composition rules; the maximum bounds the hashing work
const NewPassword = Type.String({ minLength: 8, maxLength: 128 });
const Credentials = Type.Object(
  { email: Email, password: Type.String({ minLength: 1, maxLength: 128 }) },
  { additionalProperties: false },
);
const Login = Type.Object(
  { token: Type.String(), expiresAt: Type.String({ format: 'date-time' }) },
  { additionalProperties: false },
);
// `type: 'null'` makes the OpenAPI list no content; typed undefined, so `send(undefined)` sends an empty body
// (a null would be sent as the text "null")
const NoContent = Type.Unsafe<undefined>({ type: 'null', description: 'No body' });

export function accountRoutes(
  fastify: FastifyInstance,
  { store, sendMail, webUrl }: AccountDeps,
): void {
  const app = fastify.withTypeProvider<TypeBoxTypeProvider>();

  app.post(
    '/auth/register',
    {
      config: { public: true, rateLimit: AUTH_LIMIT },
      schema: {
        tags: ['accounts'],
        summary: 'Create an account and email a confirmation link',
        description:
          'Answers 202 whether or not the email is already registered, so nobody can test which emails have an account. ' +
          'Registering again before confirming sends another link and keeps the earlier ones: each link confirms the password it was sent for.',
        body: Type.Object({ email: Email, password: NewPassword }, { additionalProperties: false }),
        response: { 202: NoContent, ...errorResponses(503) },
      },
    },
    async (request, reply) => {
      const email = request.body.email.toLowerCase();
      // Hashed before the lookup, so the answer takes as long whether or not the email is taken
      const passwordHash = await hashPassword(request.body.password);
      const token = newToken();
      const registration = await store.register(email, passwordHash, {
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + CONFIRMATION_LIFETIME_MS),
      });

      if (registration === 'pending') {
        const link = new URL('/confirm', webUrl);
        link.searchParams.set('token', token);
        try {
          await sendMail({
            to: email,
            subject: 'Confirm your Area-Flow account',
            text: `Open this link within 24 hours to confirm your account:\n\n${link.href}\n\nIf you did not register, ignore this email.`,
          });
        } catch (error) {
          // The code only: the message may repeat the address
          request.log.error(
            { reason: (error as { code?: string }).code },
            'confirmation email not sent',
          );
          throw new HttpError(
            503,
            'MAIL_UNAVAILABLE',
            'The confirmation email could not be sent; register again later',
          );
        }
      }
      return reply.code(202).send(undefined);
    },
  );

  app.post(
    '/auth/confirm',
    {
      config: { public: true, rateLimit: AUTH_LIMIT },
      schema: {
        tags: ['accounts'],
        summary: 'Confirm an email with the token of its link',
        body: Type.Object(
          { token: Type.String({ minLength: 1, maxLength: 128 }) },
          { additionalProperties: false },
        ),
        response: { 204: NoContent, ...errorResponses(410) },
      },
    },
    async (request, reply) => {
      if (!(await store.confirm(hashToken(request.body.token), new Date()))) {
        throw new HttpError(
          410,
          'CONFIRMATION_INVALID',
          'Unknown, used or expired link; register again for a new one',
        );
      }
      return reply.code(204).send(undefined);
    },
  );

  app.post(
    '/auth/login',
    {
      config: { public: true, rateLimit: AUTH_LIMIT },
      schema: {
        tags: ['accounts'],
        summary: 'Open a session',
        description: `The token goes in \`Authorization: Bearer <token>\`; it expires after ${SESSION_LIFETIME_MS / (24 * HOUR)} days.`,
        body: Credentials,
        response: { 200: Login, ...errorResponses(401, 403) },
      },
    },
    async (request) => {
      const account = await store.findByEmail(request.body.email.toLowerCase());
      // An unknown email still costs one verification, so timing does not tell which emails exist
      const valid = await verifyPassword(
        request.body.password,
        account?.passwordHash ?? DECOY_HASH,
      );
      if (!account || !valid) {
        throw new HttpError(401, 'INVALID_CREDENTIALS', 'Wrong email or password');
      }
      // Only after the right password, so it tells nothing to someone who does not own the account
      if (!account.confirmedAt) {
        throw new HttpError(403, 'EMAIL_NOT_CONFIRMED', 'Open the link sent by email first');
      }

      const token = newToken();
      const now = new Date();
      const expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS);
      await store.createSession(account.id, hashToken(token), expiresAt, now);
      return { token, expiresAt: expiresAt.toISOString() };
    },
  );

  app.post(
    '/auth/logout',
    {
      schema: {
        tags: ['accounts'],
        summary: 'Close the calling session',
        response: { 204: NoContent },
      },
    },
    async (request, reply) => {
      await store.deleteSession(sessionOf(request).id);
      return reply.code(204).send(undefined);
    },
  );
}
