// What the account routes and the session guard read and write, and its PostgreSQL implementation.
import type { Session } from '../api/auth.ts';
import type { Db } from '../db.ts';

export interface Account {
  id: string;
  email: string;
  passwordHash: string;
  confirmedAt: Date | null;
}

/** What a registration did: only `pending` means a confirmation link must be sent. */
export type Registration = 'pending' | 'already-confirmed';

/** Every token arrives as its SHA-256 (hashToken): the store never sees a usable one. */
export interface AccountStore {
  /**
   * Creates the account, or for an unconfirmed one adds a link beside the earlier ones; a confirmed one is left as is.
   * Each link carries the password hash it was created with and confirming applies that one, so a later registration
   * can never change what an earlier link confirms.
   */
  register(
    email: string,
    passwordHash: string,
    link: { tokenHash: string; expiresAt: Date },
  ): Promise<Registration>;
  /** Uses the link once; false if it is unknown, already used or expired. */
  confirm(tokenHash: string, now: Date): Promise<boolean>;
  findByEmail(email: string): Promise<Account | null>;
  findById(id: string): Promise<Account | null>;
  /** Also deletes the user's expired sessions, the only clean-up they get. */
  createSession(userId: string, tokenHash: string, expiresAt: Date, now: Date): Promise<void>;
  findSession(tokenHash: string, now: Date): Promise<Session | null>;
  deleteSession(tokenHash: string): Promise<void>;
}

export function prismaAccountStore(db: Db): AccountStore {
  return {
    register: (email, passwordHash, link) =>
      db.$transaction(async (tx) => {
        const existing = await tx.user.findUnique({ where: { email } });
        if (existing?.confirmedAt) return 'already-confirmed';
        // Upsert: two registrations racing on a new email cannot both insert it. An existing row keeps its password:
        // anyone can register an email, so only a link, sent to its owner, may change it
        const user = await tx.user.upsert({
          where: { email },
          create: { email, passwordHash },
          update: {},
        });
        // Earlier links stay valid, so the owner's own link still works whoever registered after; only dead ones go
        await tx.emailConfirmation.deleteMany({
          where: { userId: user.id, expiresAt: { lte: new Date() } },
        });
        await tx.emailConfirmation.create({ data: { ...link, passwordHash, userId: user.id } });
        return 'pending';
      }),

    confirm: (tokenHash, now) =>
      db.$transaction(async (tx) => {
        const link = await tx.emailConfirmation.findUnique({ where: { tokenHash } });
        if (!link) return false;
        // Deleted before use: of two requests with the same link, only one deletes the row
        const { count } = await tx.emailConfirmation.deleteMany({ where: { tokenHash } });
        if (count === 0 || link.expiresAt <= now) return false;
        await tx.user.update({
          where: { id: link.userId },
          data: { confirmedAt: now, passwordHash: link.passwordHash },
        });
        // The account is confirmed: its other links would only confirm another password
        await tx.emailConfirmation.deleteMany({ where: { userId: link.userId } });
        return true;
      }),

    findByEmail: (email) => db.user.findUnique({ where: { email } }),
    findById: (id) => db.user.findUnique({ where: { id } }),

    createSession: async (userId, tokenHash, expiresAt, now) => {
      await db.$transaction([
        db.session.deleteMany({ where: { userId, expiresAt: { lte: now } } }),
        db.session.create({ data: { userId, tokenHash, expiresAt } }),
      ]);
    },

    findSession: async (tokenHash, now) => {
      const session = await db.session.findUnique({ where: { tokenHash } });
      if (!session || session.expiresAt <= now) return null;
      return { id: session.tokenHash, userId: session.userId };
    },

    deleteSession: async (tokenHash) => {
      await db.session.deleteMany({ where: { tokenHash } });
    },
  };
}

/** For building the app with no database: the OpenAPI script. No session exists, every write fails. */
export const offlineAccountStore: AccountStore = {
  register: offline,
  confirm: offline,
  findByEmail: offline,
  findById: offline,
  createSession: offline,
  findSession: () => Promise.resolve(null),
  deleteSession: offline,
};

function offline(): Promise<never> {
  return Promise.reject(new Error('No account store: the app was built without a database'));
}
