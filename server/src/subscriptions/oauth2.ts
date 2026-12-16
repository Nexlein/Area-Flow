// Talks to an OAuth2 provider: the consent URL (with PKCE), the code exchange, the refresh and the revocation.
// RFC 6749 (OAuth 2.0), RFC 7636 (PKCE), RFC 7009 (revocation); choices: docs/architecture/auth.md, "Service accounts".
import { createHash, randomBytes } from 'node:crypto';
import type { OAuthClient } from '../config.ts';
import type { OAuth2Settings } from '../engine/contract/index.ts';

/** A provider that does not answer in this time fails the request; a connection or a run never hangs on it. */
export const PROVIDER_TIMEOUT_MS = 10_000;

/** What a token endpoint granted. `expiresAt` null: the provider gave no lifetime, the token is used until refused. */
export interface TokenSet {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  scopes: string[];
  /** The webhook of a provider that gives one (OAuth2Settings.webhook), at the code exchange only. */
  webhookUrl?: string;
}

/**
 * A refusal or an unusable answer from the provider. `code` is the RFC 6749 §5.2 error when the provider sent one
 * (`invalid_grant`: the code or refresh token is dead), else ours: `unreachable`, `bad_response`, `http_<status>`.
 * Never the response body: it may hold a token.
 */
export class OAuthError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(`the provider refused: ${code}`);
    this.name = 'OAuthError';
    this.code = code;
  }
}

/** RFC 7636 S256: the verifier stays on the server; the provider sees its hash, then checks the verifier at exchange. */
export function newPkce(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}

/** The provider's consent page for this app, these scopes and this one-time `state`. */
export function authorizationUrl(
  settings: OAuth2Settings,
  client: OAuthClient,
  request: { redirectUri: string; state: string; codeChallenge: string },
): URL {
  const url = new URL(settings.authorizeUrl);
  const params = {
    response_type: 'code',
    client_id: client.clientId,
    redirect_uri: request.redirectUri,
    scope: settings.scopes.join(' '),
    state: request.state,
    code_challenge: request.codeChallenge,
    code_challenge_method: 'S256',
  };
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  return url;
}

export function exchangeCode(
  settings: OAuth2Settings,
  client: OAuthClient,
  grant: { code: string; redirectUri: string; codeVerifier: string },
  now: Date,
): Promise<TokenSet> {
  const params = {
    grant_type: 'authorization_code',
    code: grant.code,
    redirect_uri: grant.redirectUri,
    code_verifier: grant.codeVerifier,
  };
  return tokenRequest(settings, client, params, now, settings.scopes).then(({ tokens, body }) => {
    if (!settings.webhook) return tokens;
    return { ...tokens, webhookUrl: webhookUrlOf(body.webhook, settings.webhook.urlPrefix) };
  });
}

/** `webhook.url` of a token answer; refused unless it is where the Service says its webhooks live. */
function webhookUrlOf(webhook: unknown, prefix: string): string {
  const url =
    typeof webhook === 'object' && webhook !== null
      ? (webhook as Record<string, unknown>).url
      : undefined;
  // Parsed first: `..` in the path would pass a plain prefix check and lead elsewhere
  if (typeof url !== 'string' || !URL.canParse(url) || !new URL(url).href.startsWith(prefix)) {
    throw new OAuthError('bad_response');
  }
  return new URL(url).href;
}

/** `scopes`: what the token had, kept when the provider does not repeat them (RFC 6749 §5.1). */
export function refreshTokens(
  settings: OAuth2Settings,
  client: OAuthClient,
  refreshToken: string,
  scopes: readonly string[],
  now: Date,
): Promise<TokenSet> {
  const params = { grant_type: 'refresh_token', refresh_token: refreshToken };
  return tokenRequest(settings, client, params, now, scopes).then(({ tokens }) => tokens);
}

/** RFC 7009: the provider forgets the token, so a copy taken before the disconnection stops working too. */
export async function revokeToken(
  settings: OAuth2Settings & { revokeUrl: string },
  client: OAuthClient,
  token: { value: string; hint: 'access_token' | 'refresh_token' },
): Promise<void> {
  const params = { token: token.value, token_type_hint: token.hint };
  const response = await post(settings.revokeUrl, client, settings.clientAuth, params);
  // RFC 7009 §2.2: 200 even for a token already invalid
  if (!response.ok) throw new OAuthError(`http_${response.status}`);
}

/** A webhook is deleted by a DELETE on its own URL, with no other credential (Discord's webhook resource). */
export async function deleteWebhook(url: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'DELETE',
      redirect: 'error',
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
  } catch {
    throw new OAuthError('unreachable');
  }
  if (!response.ok) throw new OAuthError(`http_${response.status}`);
}

async function tokenRequest(
  settings: OAuth2Settings,
  client: OAuthClient,
  params: Record<string, string>,
  now: Date,
  requestedScopes: readonly string[],
): Promise<{ tokens: TokenSet; body: Record<string, unknown> }> {
  const response = await post(settings.tokenUrl, client, settings.clientAuth, params);
  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    parsed = undefined;
  }
  // Not a JSON object (text, `null`, an array): no token and no error code to read
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new OAuthError(response.ok ? 'bad_response' : `http_${response.status}`);
  }
  const body = parsed as Record<string, unknown>;
  // Some providers (GitHub) answer an error with 200 and an `error` field
  if (!response.ok || (body.error !== undefined && body.error !== null)) {
    throw new OAuthError(errorCode(body.error) ?? `http_${response.status}`);
  }

  const { access_token, refresh_token, expires_in, token_type, scope } = body;
  // RFC 6749 Appendix A.12: printable ASCII. Else it breaks the Authorization header, whose error repeats it
  if (typeof access_token !== 'string' || !/^[\x20-\x7e]+$/.test(access_token)) {
    throw new OAuthError('bad_response');
  }
  // RFC 6749 §7.1: we only know how to use bearer tokens
  if (typeof token_type === 'string' && token_type.toLowerCase() !== 'bearer') {
    throw new OAuthError('unsupported_token_type');
  }
  const tokens = {
    accessToken: access_token,
    refreshToken: typeof refresh_token === 'string' && refresh_token !== '' ? refresh_token : null,
    expiresAt: expiryOf(expires_in, now),
    scopes: typeof scope === 'string' ? scope.split(/[ ,]+/).filter(Boolean) : [...requestedScopes],
  };
  return { tokens, body };
}

/** `expires_in` in seconds (RFC 6749 §5.1), also when a provider sends it as text; none when it is no positive number. */
function expiryOf(expiresIn: unknown, now: Date): Date | null {
  const seconds = typeof expiresIn === 'string' ? Number(expiresIn) : expiresIn;
  if (typeof seconds !== 'number' || !(seconds > 0)) return null;
  const expiresAt = new Date(now.getTime() + seconds * 1000);
  // Too far for a date (Infinity, 1e300): treated as no expiry, as a missing one is
  return Number.isNaN(expiresAt.getTime()) ? null : expiresAt;
}

/** The app proves itself with HTTP Basic, its id and secret form-encoded first (RFC 6749 §2.3.1), or in the form. */
async function post(
  url: string,
  client: OAuthClient,
  clientAuth: OAuth2Settings['clientAuth'],
  params: Record<string, string>,
): Promise<Response> {
  const form = new URLSearchParams(params);
  const headers: Record<string, string> = {
    'content-type': 'application/x-www-form-urlencoded',
    // GitHub answers form-encoded unless asked for JSON
    accept: 'application/json',
  };
  if (clientAuth === 'body') {
    form.set('client_id', client.clientId);
    form.set('client_secret', client.clientSecret);
  } else {
    const pair = `${formEncode(client.clientId)}:${formEncode(client.clientSecret)}`;
    headers.authorization = `Basic ${Buffer.from(pair).toString('base64')}`;
  }
  try {
    return await fetch(url, {
      method: 'POST',
      headers,
      body: form,
      // A redirect would resend the client secret and the code elsewhere
      redirect: 'error',
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
  } catch {
    throw new OAuthError('unreachable');
  }
}

function formEncode(value: string): string {
  return new URLSearchParams({ v: value }).toString().slice(2);
}

/** The provider's error code if it is a plain RFC 6749 code, never free text that could repeat a value. */
function errorCode(error: unknown): string | null {
  return typeof error === 'string' && /^[a-z_]{1,64}$/.test(error) ? error : null;
}
