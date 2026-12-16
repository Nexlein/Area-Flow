// Connects and disconnects a user's account on an OAuth2 Service; its tokens are stored sealed, never plain.
// Flow and lifecycle: docs/architecture/auth.md, "Service accounts".
import type { OAuthClient } from '../config.ts';
import type { OAuth2Settings, ServiceDefinition } from '../engine/contract/index.ts';
import { hashToken, newToken } from '../api/auth.ts';
import {
  authorizationUrl,
  deleteWebhook,
  exchangeCode,
  newPkce,
  OAuthError,
  revokeToken,
  type TokenSet,
} from './oauth2.ts';
import type { Sealer } from './sealing.ts';
import type { ConnectedService, SealedTokens, SubscriptionStore } from './store.ts';

export type OAuth2Service = ServiceDefinition & { auth: OAuth2Settings };

export function isOAuth2Service(service: ServiceDefinition): service is OAuth2Service {
  return service.auth.kind === 'oauth2';
}

/** The app registered with the Service's provider; server.ts loads one for every OAuth2 Service before listening. */
export function clientFor(
  clients: ReadonlyMap<string, OAuthClient>,
  service: OAuth2Service,
): OAuthClient {
  const client = clients.get(service.id);
  if (!client) throw new Error(`no OAuth2 app configured for ${service.id}`);
  return client;
}

/** Each account holds two tokens, and for some Services a webhook URL, sealed apart. */
export type TokenKind = 'access' | 'refresh' | 'webhook';

/** Time to grant the consent; a callback after it is refused. */
export const CONNECTION_LIFETIME_MS = 10 * 60_000;

/** Why a connection did not complete; the web client translates it. */
export type ConnectionFailure = 'access_denied' | 'state_invalid' | 'connection_failed';

/** What the provider appended to the web client's callback URL, which the client posts back signed in. */
export interface Callback {
  state: string;
  code?: string;
  error?: string;
}

export interface ConnectionLog {
  warn(details: object, message: string): void;
}

export interface ConnectionDeps {
  store: SubscriptionStore;
  sealer: Sealer;
  /** The app registered with each OAuth2 Service's provider (src/config.ts). */
  clients: ReadonlyMap<string, OAuthClient>;
  /** The web client's address: the provider sends the user back to its callback page, which posts to the server. */
  webUrl: string;
  log: ConnectionLog;
}

export interface Connections {
  /** The provider's consent page; the state it carries is stored for the callback. */
  start(userId: string, service: OAuth2Service): Promise<URL>;
  /** Uses the state once, exchanges the code and stores the tokens sealed; null when connected. */
  complete(
    userId: string,
    service: OAuth2Service,
    callback: Callback,
  ): Promise<ConnectionFailure | null>;
  /** Deletes the account and revokes its token at the provider if it can; false if it was not connected. */
  disconnect(userId: string, service: OAuth2Service): Promise<boolean>;
  list(userId: string): Promise<ConnectedService[]>;
}

/** Where each token is sealed: a token copied into another user's or Service's row does not open (sealing.ts). */
export function tokenPlace(userId: string, serviceId: string, kind: TokenKind): string {
  return `${userId}/${serviceId}/${kind}`;
}

export function sealTokens(
  sealer: Sealer,
  userId: string,
  serviceId: string,
  tokens: TokenSet,
): SealedTokens {
  return {
    accessToken: sealer.seal(tokens.accessToken, tokenPlace(userId, serviceId, 'access')),
    refreshToken:
      tokens.refreshToken === null
        ? null
        : sealer.seal(tokens.refreshToken, tokenPlace(userId, serviceId, 'refresh')),
    scopes: tokens.scopes,
    expiresAt: tokens.expiresAt,
    // Left out, not null: a refresh brings no webhook and must keep the stored one
    ...(tokens.webhookUrl !== undefined && {
      webhook: sealer.seal(tokens.webhookUrl, tokenPlace(userId, serviceId, 'webhook')),
    }),
  };
}

export function createConnections({
  store,
  sealer,
  clients,
  webUrl,
  log,
}: ConnectionDeps): Connections {
  const clientOf = (service: OAuth2Service) => clientFor(clients, service);
  const base = webUrl.endsWith('/') ? webUrl : `${webUrl}/`;
  const redirectUri = (service: OAuth2Service) =>
    new URL(`services/${service.id}/callback`, base).href;

  return {
    async start(userId, service) {
      const state = newToken();
      const { verifier, challenge } = newPkce();
      const now = new Date();
      await store.startConnection(
        hashToken(state),
        { userId, serviceId: service.id, codeVerifier: verifier },
        new Date(now.getTime() + CONNECTION_LIFETIME_MS),
        now,
      );
      return authorizationUrl(service.auth, clientOf(service), {
        redirectUri: redirectUri(service),
        state,
        codeChallenge: challenge,
      });
    },

    async complete(userId, service, { state, code, error }) {
      // The state comes first: it proves the caller started this connection. Another user's state is refused, so a
      // consent link sent to a victim never connects the victim's account to the sender's (RFC 9700, section 4.7)
      const pending = await store.takeConnection(hashToken(state), new Date());
      if (!pending || pending.serviceId !== service.id || pending.userId !== userId) {
        return 'state_invalid';
      }
      if (error !== undefined || !code) {
        return error === 'access_denied' ? 'access_denied' : 'connection_failed';
      }

      let tokens: TokenSet;
      try {
        tokens = await exchangeCode(
          service.auth,
          clientOf(service),
          { code, redirectUri: redirectUri(service), codeVerifier: pending.codeVerifier },
          new Date(),
        );
      } catch (failure) {
        if (!(failure instanceof OAuthError)) throw failure;
        log.warn({ service: service.id, reason: failure.code }, 'Service connection refused');
        return 'connection_failed';
      }
      await store.save(
        pending.userId,
        service.id,
        sealTokens(sealer, pending.userId, service.id, tokens),
      );
      return null;
    },

    async disconnect(userId, service) {
      const removed = await store.remove(userId, service.id);
      if (!removed) return false;
      if (removed.webhook) {
        // Best effort too: who holds the URL can post to the channel until the webhook is deleted
        try {
          await deleteWebhook(
            sealer.open(removed.webhook, tokenPlace(userId, service.id, 'webhook')),
          );
        } catch (failure) {
          const reason = failure instanceof OAuthError ? failure.code : (failure as Error).name;
          log.warn({ service: service.id, reason }, 'webhook not deleted at the provider');
        }
      }
      const { revokeUrl } = service.auth;
      if (revokeUrl !== undefined) {
        // Best effort: the account is already gone here, and the provider's own page can still revoke the app
        try {
          const [sealed, kind] = removed.refreshToken
            ? [removed.refreshToken, 'refresh' as const]
            : [removed.accessToken, 'access' as const];
          await revokeToken({ ...service.auth, revokeUrl }, clientOf(service), {
            value: sealer.open(sealed, tokenPlace(userId, service.id, kind)),
            hint: kind === 'refresh' ? 'refresh_token' : 'access_token',
          });
        } catch (failure) {
          const reason = failure instanceof OAuthError ? failure.code : (failure as Error).name;
          log.warn({ service: service.id, reason }, 'token not revoked at the provider');
        }
      }
      return true;
    },

    list: (userId) => store.list(userId),
  };
}

/** For building the app with no database: the OpenAPI script. Nothing is connected, and nothing can be. */
export const offlineConnections: Connections = {
  start: offline,
  complete: offline,
  disconnect: offline,
  list: offline,
};

function offline(): Promise<never> {
  return Promise.reject(new Error('No connections: the app was built without a database'));
}
