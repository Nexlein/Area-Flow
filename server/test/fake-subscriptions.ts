// In-memory subscription store and a scripted OAuth2 provider for the Service account tests: CI has no database.
import { mock, type TestContext } from 'node:test';
import type { OAuth2Settings, ServiceDefinition, Text } from '../src/engine/contract/index.ts';
import type { OAuth2Service } from '../src/subscriptions/connections.ts';
import type {
  PendingConnection,
  SealedTokens,
  SubscriptionStore,
} from '../src/subscriptions/store.ts';

export interface FakeSubscriptions extends SubscriptionStore {
  pending: Map<string, PendingConnection & { expiresAt: Date }>;
  /** By `<user id>/<service id>`. */
  rows: Map<string, SealedTokens & { connectedAt: Date }>;
  /** Workflow id to owner id. */
  owners: Map<string, string>;
}

export function fakeSubscriptions(): FakeSubscriptions {
  const pending = new Map<string, PendingConnection & { expiresAt: Date }>();
  const rows = new Map<string, SealedTokens & { connectedAt: Date }>();
  const owners = new Map<string, string>();
  const key = (userId: string, serviceId: string) => `${userId}/${serviceId}`;

  return {
    pending,
    rows,
    owners,
    startConnection: (stateHash, connection, expiresAt, now) => {
      for (const [hash, row] of pending)
        if (
          row.userId === connection.userId &&
          (row.expiresAt <= now || row.serviceId === connection.serviceId)
        )
          pending.delete(hash);
      pending.set(stateHash, { ...connection, expiresAt });
      return Promise.resolve();
    },
    takeConnection: (stateHash, now) => {
      const row = pending.get(stateHash);
      pending.delete(stateHash);
      if (!row || row.expiresAt <= now) return Promise.resolve(null);
      const { userId, serviceId, codeVerifier } = row;
      return Promise.resolve({ userId, serviceId, codeVerifier });
    },
    save: (userId, serviceId, tokens) => {
      const connectedAt = rows.get(key(userId, serviceId))?.connectedAt ?? new Date();
      rows.set(key(userId, serviceId), { ...tokens, connectedAt });
      return Promise.resolve();
    },
    update: (userId, serviceId, tokens) => {
      const row = rows.get(key(userId, serviceId));
      // As PostgreSQL does: a column `tokens` leaves out keeps its value
      if (row) rows.set(key(userId, serviceId), { ...row, ...tokens });
      return Promise.resolve(row !== undefined);
    },
    find: (userId, serviceId) => {
      const row = rows.get(key(userId, serviceId));
      if (!row) return Promise.resolve(null);
      const { accessToken, refreshToken, scopes, expiresAt, webhook } = row;
      return Promise.resolve({
        accessToken,
        refreshToken,
        scopes,
        expiresAt,
        ...(webhook && { webhook }),
      });
    },
    list: (userId) =>
      Promise.resolve(
        [...rows]
          .filter(([k]) => k.startsWith(`${userId}/`))
          .map(([k, row]) => ({
            serviceId: k.slice(userId.length + 1),
            scopes: row.scopes,
            connectedAt: row.connectedAt,
          })),
      ),
    remove: (userId, serviceId) => {
      const row = rows.get(key(userId, serviceId));
      rows.delete(key(userId, serviceId));
      return Promise.resolve(row ?? null);
    },
    ownerOf: (workflowId) => Promise.resolve(owners.get(workflowId) ?? null),
  };
}

const text = (en: string): Text => ({ en, fr: `${en} (fr)` });

export const PROVIDER = 'https://provider.test';

export const oauth2Settings: OAuth2Settings = {
  kind: 'oauth2',
  authorizeUrl: `${PROVIDER}/authorize`,
  tokenUrl: `${PROVIDER}/token`,
  revokeUrl: `${PROVIDER}/revoke`,
  scopes: ['read', 'write'],
};

/** A Service the user connects with OAuth2, calling the API of `PROVIDER`. */
export const oauthService: OAuth2Service = {
  id: 'acme',
  name: 'Acme',
  description: text('A test Service with accounts'),
  auth: oauth2Settings,
  origins: ['https://api.provider.test'],
  actions: [],
  reactions: [],
};

export const plainService: ServiceDefinition = {
  ...oauthService,
  id: 'plain',
  name: 'Plain',
  auth: { kind: 'none' },
};

export const CLIENTS = new Map([['acme', { clientId: 'acme-app', clientSecret: 'acme-secret' }]]);

export interface ProviderCall {
  url: string;
  form: Record<string, string>;
}

/**
 * Replaces fetch: the token and revoke endpoints answer with `answers` by URL (default: a fresh token pair), and every
 * other URL with 200 "ok". Returns the calls, in order, with their headers for the Service API calls.
 */
export function scriptedProvider(
  t: TestContext,
  answers: Partial<Record<string, () => Response>> = {},
): { calls: ProviderCall[]; headers: Headers[] } {
  const calls: ProviderCall[] = [];
  const headers: Headers[] = [];
  let issued = 0;
  mock.method(globalThis, 'fetch', (input: string | URL, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({
      url,
      form: Object.fromEntries((init.body as URLSearchParams | undefined) ?? []),
    });
    headers.push(new Headers(init.headers));
    const answer = answers[url];
    if (answer) return Promise.resolve(answer());
    if (url === oauth2Settings.tokenUrl) {
      issued++;
      return Promise.resolve(
        Response.json({
          access_token: `access-${issued}`,
          refresh_token: `refresh-${issued}`,
          expires_in: 3600,
          token_type: 'bearer',
        }),
      );
    }
    return Promise.resolve(new Response('ok'));
  });
  t.after(() => mock.restoreAll());
  return { calls, headers };
}
