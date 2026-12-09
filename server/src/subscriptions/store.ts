// What the Service account connections read and write, and its PostgreSQL implementation. Tokens come in and go out
// sealed (sealing.ts): the store never sees a usable one.
import type { Db } from '../db.ts';

/** What Prisma reads and writes for a `Bytes` column. */
type Bytes = Uint8Array<ArrayBuffer>;

/** A Service account's tokens, sealed. `expiresAt` null: the provider gave the access token no lifetime. */
export interface SealedTokens {
  accessToken: Bytes;
  refreshToken: Bytes | null;
  scopes: string[];
  expiresAt: Date | null;
}

/** A connection the user started: what the callback needs, found by the SHA-256 of its `state`. */
export interface PendingConnection {
  userId: string;
  serviceId: string;
  codeVerifier: string;
}

export interface ConnectedService {
  serviceId: string;
  scopes: string[];
  connectedAt: Date;
}

export interface SubscriptionStore {
  /** Also deletes the user's expired pending connections and their earlier one for this Service: one link at a time. */
  startConnection(
    stateHash: string,
    pending: PendingConnection,
    expiresAt: Date,
    now: Date,
  ): Promise<void>;
  /** Uses the state once: null if it is unknown, already used or expired. */
  takeConnection(stateHash: string, now: Date): Promise<PendingConnection | null>;
  /** Creates the user's account on the Service, or replaces its tokens when they connect again. */
  save(userId: string, serviceId: string, tokens: SealedTokens): Promise<void>;
  /** Replaces the tokens after a refresh; false when the account was disconnected meanwhile, so it is not recreated. */
  update(userId: string, serviceId: string, tokens: SealedTokens): Promise<boolean>;
  find(userId: string, serviceId: string): Promise<SealedTokens | null>;
  list(userId: string): Promise<ConnectedService[]>;
  /** Deletes the account and returns its tokens, to revoke them at the provider; null if there was none. */
  remove(userId: string, serviceId: string): Promise<SealedTokens | null>;
  /** Whose account a workflow's nodes act with; null for an unknown workflow. */
  ownerOf(workflowId: string): Promise<string | null>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_COLUMNS = {
  accessTokenEncrypted: true,
  refreshTokenEncrypted: true,
  scopes: true,
  expiresAt: true,
} as const;

export function prismaSubscriptionStore(db: Db): SubscriptionStore {
  const key = (userId: string, serviceId: string) => ({ userId_serviceId: { userId, serviceId } });
  const sealed = (tokens: SealedTokens) => ({
    accessTokenEncrypted: tokens.accessToken,
    refreshTokenEncrypted: tokens.refreshToken,
    scopes: tokens.scopes,
    expiresAt: tokens.expiresAt,
  });
  const fromRow = (row: {
    accessTokenEncrypted: Bytes;
    refreshTokenEncrypted: Bytes | null;
    scopes: string[];
    expiresAt: Date | null;
  }): SealedTokens => ({
    accessToken: row.accessTokenEncrypted,
    refreshToken: row.refreshTokenEncrypted,
    scopes: row.scopes,
    expiresAt: row.expiresAt,
  });

  return {
    startConnection: async (stateHash, pending, expiresAt, now) => {
      await db.$transaction([
        db.oAuthState.deleteMany({
          where: {
            userId: pending.userId,
            OR: [{ expiresAt: { lte: now } }, { serviceId: pending.serviceId }],
          },
        }),
        db.oAuthState.create({ data: { stateHash, ...pending, expiresAt } }),
      ]);
    },

    takeConnection: (stateHash, now) =>
      db.$transaction(async (tx) => {
        const row = await tx.oAuthState.findUnique({ where: { stateHash } });
        if (!row) return null;
        // Deleted before use: of two callbacks with the same state, only one deletes the row
        const { count } = await tx.oAuthState.deleteMany({ where: { stateHash } });
        if (count === 0 || row.expiresAt <= now) return null;
        return { userId: row.userId, serviceId: row.serviceId, codeVerifier: row.codeVerifier };
      }),

    save: async (userId, serviceId, tokens) => {
      await db.subscription.upsert({
        where: key(userId, serviceId),
        create: { userId, serviceId, ...sealed(tokens) },
        update: sealed(tokens),
      });
    },

    update: async (userId, serviceId, tokens) => {
      const { count } = await db.subscription.updateMany({
        where: { userId, serviceId },
        data: sealed(tokens),
      });
      return count === 1;
    },

    find: async (userId, serviceId) => {
      const row = await db.subscription.findUnique({
        where: key(userId, serviceId),
        select: TOKEN_COLUMNS,
      });
      return row && fromRow(row);
    },

    list: async (userId) => {
      const rows = await db.subscription.findMany({
        where: { userId },
        select: { serviceId: true, scopes: true, createdAt: true },
        orderBy: { serviceId: 'asc' },
      });
      return rows.map((row) => ({
        serviceId: row.serviceId,
        scopes: row.scopes,
        connectedAt: row.createdAt,
      }));
    },

    remove: (userId, serviceId) =>
      db.$transaction(async (tx) => {
        const row = await tx.subscription.findUnique({
          where: key(userId, serviceId),
          select: TOKEN_COLUMNS,
        });
        if (!row) return null;
        const { count } = await tx.subscription.deleteMany({ where: { userId, serviceId } });
        return count === 0 ? null : fromRow(row);
      }),

    ownerOf: async (workflowId) => {
      // The column is a UUID: another string would make PostgreSQL fail instead of finding nothing
      if (!UUID.test(workflowId)) return null;
      const workflow = await db.workflow.findUnique({
        where: { id: workflowId },
        select: { userId: true },
      });
      return workflow?.userId ?? null;
    },
  };
}

/** For building the app with no database: the OpenAPI script. Nothing is connected, every write fails. */
export const offlineSubscriptionStore: SubscriptionStore = {
  startConnection: offline,
  takeConnection: offline,
  save: offline,
  update: offline,
  find: () => Promise.resolve(null),
  list: offline,
  remove: offline,
  ownerOf: () => Promise.resolve(null),
};

function offline(): Promise<never> {
  return Promise.reject(new Error('No subscription store: the app was built without a database'));
}
