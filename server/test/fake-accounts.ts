// In-memory account store and mailbox for route tests: CI has no database or SMTP server.
import { randomUUID } from 'node:crypto';
import type { Mail } from '../src/accounts/mail.ts';
import type { Account, AccountStore } from '../src/accounts/store.ts';
import type { AccountDeps } from '../src/api/accounts.ts';

interface Expiring {
  userId: string;
  expiresAt: Date;
}

/** A confirmation link also carries the password it confirms. */
interface Confirmation extends Expiring {
  passwordHash: string;
}

export interface FakeAccounts extends AccountDeps {
  users: Map<string, Account>;
  confirmations: Map<string, Confirmation>;
  sessions: Map<string, Expiring>;
  outbox: Mail[];
  /** Makes the next sendMail fail, as an unreachable SMTP server would. */
  failMail: boolean;
}

export const WEB_URL = 'http://web.test';

export function fakeAccounts(): FakeAccounts {
  const users = new Map<string, Account>();
  const confirmations = new Map<string, Confirmation>();
  const sessions = new Map<string, Expiring>();
  const byEmail = (email: string): Account | undefined =>
    [...users.values()].find((user) => user.email === email);

  const store: AccountStore = {
    register: (email, passwordHash, link) => {
      let user = byEmail(email);
      if (user?.confirmedAt) return Promise.resolve('already-confirmed');
      // As the real store: an existing account keeps its password, earlier links stay, only expired ones go
      if (!user) {
        user = { id: randomUUID(), email, passwordHash, confirmedAt: null };
        users.set(user.id, user);
      }
      for (const [hash, row] of confirmations)
        if (row.userId === user.id && row.expiresAt <= new Date()) confirmations.delete(hash);
      confirmations.set(link.tokenHash, {
        userId: user.id,
        passwordHash,
        expiresAt: link.expiresAt,
      });
      return Promise.resolve('pending');
    },
    confirm: (tokenHash, now) => {
      const link = confirmations.get(tokenHash);
      confirmations.delete(tokenHash);
      if (!link || link.expiresAt <= now) return Promise.resolve(false);
      const user = users.get(link.userId)!;
      user.confirmedAt = now;
      user.passwordHash = link.passwordHash;
      for (const [hash, row] of confirmations)
        if (row.userId === user.id) confirmations.delete(hash);
      return Promise.resolve(true);
    },
    findByEmail: (email) => Promise.resolve(byEmail(email) ?? null),
    findById: (id) => Promise.resolve(users.get(id) ?? null),
    createSession: (userId, tokenHash, expiresAt, now) => {
      for (const [hash, row] of sessions) {
        if (row.userId === userId && row.expiresAt <= now) sessions.delete(hash);
      }
      sessions.set(tokenHash, { userId, expiresAt });
      return Promise.resolve();
    },
    findSession: (tokenHash, now) => {
      const session = sessions.get(tokenHash);
      if (!session || session.expiresAt <= now) return Promise.resolve(null);
      return Promise.resolve({ id: tokenHash, userId: session.userId });
    },
    deleteSession: (tokenHash) => {
      sessions.delete(tokenHash);
      return Promise.resolve();
    },
  };

  const fake: FakeAccounts = {
    store,
    webUrl: WEB_URL,
    users,
    confirmations,
    sessions,
    outbox: [],
    failMail: false,
    sendMail: (mail) => {
      if (fake.failMail)
        return Promise.reject(Object.assign(new Error(mail.to), { code: 'ECONNECTION' }));
      fake.outbox.push(mail);
      return Promise.resolve();
    },
  };
  return fake;
}

/** The token of the last confirmation link sent. */
export function lastLinkToken(fake: FakeAccounts): string {
  const text = fake.outbox.at(-1)?.text ?? '';
  const link = /https?:\/\/\S+/.exec(text)?.[0];
  if (!link) throw new Error('No confirmation link was sent');
  return new URL(link).searchParams.get('token')!;
}
