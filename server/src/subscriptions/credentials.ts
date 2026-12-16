// Gives the engine the access token of a workflow owner's Service account, refreshed before it expires.
// Lifecycle: docs/architecture/auth.md, "Service accounts"; a refused token: docs/security/SEC-CRYPTO.md.
import type { OAuthClient } from '../config.ts';
import { NotConnectedError, type Credentials, type Webhooks } from '../engine/run/index.ts';
import {
  clientFor,
  isOAuth2Service,
  sealTokens,
  tokenPlace,
  type ConnectionLog,
  type OAuth2Service,
  type TokenKind,
} from './connections.ts';
import { OAuthError, refreshTokens } from './oauth2.ts';
import { TamperedError, type Sealer } from './sealing.ts';
import type { SubscriptionStore } from './store.ts';

/** Refreshed this long before it expires, so a token never lapses during the call it was given for. */
export const REFRESH_MARGIN_MS = 60_000;

/** Refusals of a dead refresh token: RFC 6749's `invalid_grant`, and GitHub's own code for it, sent with a 200. */
const DEAD_GRANT = new Set(['invalid_grant', 'bad_refresh_token']);

/** Writes of renewed tokens tried in a row: a provider that rotates refresh tokens has already voided the stored one. */
export const STORE_ATTEMPTS = 3;

export interface CredentialDeps {
  store: SubscriptionStore;
  sealer: Sealer;
  clients: ReadonlyMap<string, OAuthClient>;
  log: ConnectionLog;
  now?: () => Date;
}

export function createCredentials({
  store,
  sealer,
  clients,
  log,
  now = () => new Date(),
}: CredentialDeps): Credentials {
  /** One refresh per account at a time: a provider that rotates refresh tokens would refuse the second. */
  const refreshing = new Map<string, Promise<string>>();

  /** Opens a stored token; a token that fails its integrity check is never used, and the account must be connected again. */
  const open = (sealed: Uint8Array, owner: string, service: OAuth2Service, kind: TokenKind) => {
    try {
      return sealer.open(sealed, tokenPlace(owner, service.id, kind));
    } catch (error) {
      if (!(error instanceof TamperedError)) throw error;
      log.warn(
        // `kind`, not `token`: a field named like a secret is redacted from the logs (logger.ts)
        { service: service.id, kind },
        'stored token refused: integrity check failed',
      );
      throw new NotConnectedError(service.name);
    }
  };

  /** The account cannot be used again without the user: removed, so their Services page shows it disconnected. */
  const drop = async (owner: string, service: OAuth2Service, reason: string): Promise<never> => {
    await store.remove(owner, service.id);
    log.warn(
      { service: service.id, reason },
      'Service account disconnected: its token cannot be renewed',
    );
    throw new NotConnectedError(service.name);
  };

  const renew = async (
    owner: string,
    service: OAuth2Service,
    sealedRefresh: Uint8Array,
    scopes: readonly string[],
  ): Promise<string> => {
    const refreshToken = open(sealedRefresh, owner, service, 'refresh');

    let renewed;
    try {
      renewed = await refreshTokens(
        service.auth,
        clientFor(clients, service),
        refreshToken,
        scopes,
        now(),
      );
    } catch (error) {
      // The user revoked the app, or the refresh token expired. Anything else may pass: the step fails
      if (error instanceof OAuthError && DEAD_GRANT.has(error.code)) {
        // Unless another refresh replaced the token after this one read it: then the account is fine
        const current = await store.find(owner, service.id);
        if (current?.refreshToken && !Buffer.from(current.refreshToken).equals(sealedRefresh)) {
          return open(current.accessToken, owner, service, 'access');
        }
        return drop(owner, service, error.code);
      }
      throw error;
    }
    // A provider that does not rotate refresh tokens sends none back: the current one stays valid
    const tokens = { ...renewed, refreshToken: renewed.refreshToken ?? refreshToken };
    const sealed = sealTokens(sealer, owner, service.id, tokens);
    // A lost write would lose the account: the next refresh would send the voided token and get invalid_grant
    if (!(await tryAgain(STORE_ATTEMPTS, () => store.update(owner, service.id, sealed)))) {
      // Disconnected during the refresh: the account stays deleted
      throw new NotConnectedError(service.name);
    }
    return tokens.accessToken;
  };

  return async (workflowId, service) => {
    if (!isOAuth2Service(service)) throw new Error(`${service.id} has no accounts`);
    const owner = await store.ownerOf(workflowId);
    if (!owner) throw new NotConnectedError(service.name);

    const key = `${owner}/${service.id}`;
    const row = await store.find(owner, service.id);
    // Checked after the read: a refresh started meanwhile is joined, never doubled
    const inFlight = refreshing.get(key);
    if (inFlight) return inFlight;
    if (!row) throw new NotConnectedError(service.name);

    const left = row.expiresAt === null ? Infinity : row.expiresAt.getTime() - now().getTime();
    // With nothing to refresh it, a token is used to its last second
    if (left > (row.refreshToken ? REFRESH_MARGIN_MS : 0)) {
      return open(row.accessToken, owner, service, 'access');
    }
    if (!row.refreshToken) return drop(owner, service, 'expired');

    const refresh = renew(owner, service, row.refreshToken, row.scopes).finally(() =>
      refreshing.delete(key),
    );
    refreshing.set(key, refresh);
    return refresh;
  };
}

/** Gives the engine the webhook URL of a workflow owner's account, opened from its seal. */
export function createWebhooks({
  store,
  sealer,
  log,
}: Pick<CredentialDeps, 'store' | 'sealer' | 'log'>): Webhooks {
  return async (workflowId, service) => {
    const owner = await store.ownerOf(workflowId);
    const row = owner ? await store.find(owner, service.id) : null;
    if (!owner || !row?.webhook) throw new NotConnectedError(service.name);
    try {
      return sealer.open(row.webhook, tokenPlace(owner, service.id, 'webhook'));
    } catch (error) {
      if (!(error instanceof TamperedError)) throw error;
      log.warn({ service: service.id }, 'stored webhook refused: integrity check failed');
      throw new NotConnectedError(service.name);
    }
  };
}

/** Runs `write` up to `attempts` times in a row, until it does not throw; the last error is thrown. */
async function tryAgain<T>(attempts: number, write: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await write();
    } catch (error) {
      if (attempt >= attempts) throw error;
    }
  }
}
