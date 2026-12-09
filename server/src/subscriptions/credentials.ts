// Gives the engine the access token of a workflow owner's Service account, refreshed before it expires.
// Lifecycle: docs/architecture/auth.md, "Service accounts"; a refused token: docs/security/SEC-CRYPTO.md.
import type { OAuthClient } from '../config.ts';
import { NotConnectedError, type Credentials } from '../engine/run/index.ts';
import { sealTokens, tokenPlace, type ConnectionLog, type OAuth2Service } from './connections.ts';
import { OAuthError, refreshTokens } from './oauth2.ts';
import { TamperedError, type Sealer } from './sealing.ts';
import type { SealedTokens, SubscriptionStore } from './store.ts';

/** Refreshed this long before it expires, so a token never lapses during the call it was given for. */
export const REFRESH_MARGIN_MS = 60_000;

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
  const open = (
    sealed: Uint8Array,
    owner: string,
    service: OAuth2Service,
    kind: 'access' | 'refresh',
  ) => {
    try {
      return sealer.open(sealed, tokenPlace(owner, service.id, kind));
    } catch (error) {
      if (!(error instanceof TamperedError)) throw error;
      log.warn(
        { service: service.id, token: kind },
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
    row: SealedTokens,
  ): Promise<string> => {
    if (!row.refreshToken) return drop(owner, service, 'expired');
    const refreshToken = open(row.refreshToken, owner, service, 'refresh');
    const client = clients.get(service.id);
    if (!client) throw new Error(`no OAuth2 app configured for ${service.id}`);

    let renewed;
    try {
      renewed = await refreshTokens(service.auth, client, refreshToken, row.scopes, now());
    } catch (error) {
      // invalid_grant: the user revoked the app, or the refresh token expired. Anything else may pass: the step fails
      if (error instanceof OAuthError && error.code === 'invalid_grant') {
        // Unless another refresh replaced the token after this one read it: then the account is fine
        const current = await store.find(owner, service.id);
        if (current?.refreshToken && !Buffer.from(current.refreshToken).equals(row.refreshToken)) {
          return open(current.accessToken, owner, service, 'access');
        }
        return drop(owner, service, error.code);
      }
      throw error;
    }
    // A provider that does not rotate refresh tokens sends none back: the current one stays valid
    const tokens = { ...renewed, refreshToken: renewed.refreshToken ?? refreshToken };
    if (!(await store.update(owner, service.id, sealTokens(sealer, owner, service.id, tokens)))) {
      // Disconnected during the refresh: the account stays deleted
      throw new NotConnectedError(service.name);
    }
    return tokens.accessToken;
  };

  return async (workflowId, definition) => {
    if (definition.auth.kind !== 'oauth2') throw new Error(`${definition.id} has no accounts`);
    const service = definition as OAuth2Service;
    const owner = await store.ownerOf(workflowId);
    if (!owner) throw new NotConnectedError(service.name);

    const key = `${owner}/${service.id}`;
    const row = await store.find(owner, service.id);
    // Checked after the read: a refresh started meanwhile is joined, never doubled
    const inFlight = refreshing.get(key);
    if (inFlight) return inFlight;
    if (!row) throw new NotConnectedError(service.name);

    const fresh =
      row.expiresAt === null || row.expiresAt.getTime() - REFRESH_MARGIN_MS > now().getTime();
    if (fresh) return open(row.accessToken, owner, service, 'access');

    const refresh = renew(owner, service, row).finally(() => refreshing.delete(key));
    refreshing.set(key, refresh);
    return refresh;
  };
}
