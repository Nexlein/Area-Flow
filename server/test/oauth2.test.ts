// Tests of the OAuth2 provider calls: consent URL with PKCE, code exchange, refresh, revocation, and their failures.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mock, test, type TestContext } from 'node:test';
import type { OAuth2Settings } from '../src/engine/contract/index.ts';
import {
  authorizationUrl,
  exchangeCode,
  newPkce,
  OAuthError,
  refreshTokens,
  revokeToken,
} from '../src/subscriptions/oauth2.ts';

const settings: OAuth2Settings = {
  kind: 'oauth2',
  authorizeUrl: 'https://provider.test/authorize?prompt=consent',
  tokenUrl: 'https://provider.test/token',
  revokeUrl: 'https://provider.test/revoke',
  scopes: ['read', 'write:things'],
};
const client = { clientId: 'app id', clientSecret: 's3cret:+/' };
const NOW = new Date('2026-12-09T12:00:00Z');

interface Sent {
  url: string;
  init: RequestInit;
  form: URLSearchParams;
}

/** Answers every fetch with `answer`; returns what was sent. */
function provider(t: TestContext, answer: () => Response | Promise<Response>): Sent[] {
  const sent: Sent[] = [];
  mock.method(globalThis, 'fetch', (url: string, init: RequestInit) => {
    sent.push({ url, init, form: init.body as URLSearchParams });
    return Promise.resolve(answer());
  });
  t.after(() => mock.restoreAll());
  return sent;
}

const json = (body: object, status = 200) => Response.json(body, { status });

test('the consent URL carries the app, the scopes, the state and the PKCE challenge', () => {
  const { verifier, challenge } = newPkce();
  const url = authorizationUrl(settings, client, {
    redirectUri: 'https://api.test/services/x/callback',
    state: 'the-state',
    codeChallenge: challenge,
  });

  assert.equal(url.origin + url.pathname, 'https://provider.test/authorize');
  assert.equal(url.searchParams.get('prompt'), 'consent', 'the provider’s own parameters stay');
  assert.deepEqual(Object.fromEntries([...url.searchParams].filter(([k]) => k !== 'prompt')), {
    response_type: 'code',
    client_id: 'app id',
    redirect_uri: 'https://api.test/services/x/callback',
    scope: 'read write:things',
    state: 'the-state',
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  assert.equal(createHash('sha256').update(verifier).digest('base64url'), challenge);
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/, 'RFC 7636: 43 to 128 unreserved characters');
  assert.ok(!url.href.includes('s3cret'), 'the client secret never goes to the browser');
});

test('the code exchange authenticates the app with HTTP Basic and sends the PKCE verifier', async (t) => {
  const sent = provider(t, () =>
    json({ access_token: 'at', refresh_token: 'rt', expires_in: 3600, token_type: 'Bearer' }),
  );

  const tokens = await exchangeCode(
    settings,
    client,
    { code: 'the-code', redirectUri: 'https://api.test/cb', codeVerifier: 'v' },
    NOW,
  );

  assert.deepEqual(tokens, {
    accessToken: 'at',
    refreshToken: 'rt',
    expiresAt: new Date('2026-12-09T13:00:00Z'),
    scopes: ['read', 'write:things'],
  });
  const [request] = sent;
  assert.equal(request?.url, 'https://provider.test/token');
  assert.equal(request?.init.redirect, 'error', 'a redirect would resend the secret elsewhere');
  const headers = request?.init.headers as Record<string, string>;
  const basic = Buffer.from(headers.authorization!.replace('Basic ', ''), 'base64').toString();
  assert.equal(basic, 'app+id:s3cret%3A%2B%2F', 'id and secret are form-encoded before Basic');
  assert.deepEqual(Object.fromEntries(request.form), {
    grant_type: 'authorization_code',
    code: 'the-code',
    redirect_uri: 'https://api.test/cb',
    code_verifier: 'v',
  });
});

test('a provider that reads the app from the form gets it there, and no Basic header', async (t) => {
  const sent = provider(t, () => json({ access_token: 'at' }));
  await refreshTokens({ ...settings, clientAuth: 'body' }, client, 'rt', ['read'], NOW);

  assert.equal((sent[0]?.init.headers as Record<string, string>).authorization, undefined);
  assert.equal(sent[0]?.form.get('client_id'), 'app id');
  assert.equal(sent[0]?.form.get('client_secret'), 's3cret:+/');
});

test('a refresh keeps the scopes the provider does not repeat, and reads comma lists', async (t) => {
  let answer: object = { access_token: 'new' };
  const sent = provider(t, () => json(answer));

  const kept = await refreshTokens(settings, client, 'rt', ['read'], NOW);
  assert.deepEqual(kept, {
    accessToken: 'new',
    refreshToken: null,
    expiresAt: null,
    scopes: ['read'],
  });
  assert.deepEqual(Object.fromEntries(sent[0]!.form), {
    grant_type: 'refresh_token',
    refresh_token: 'rt',
  });

  answer = { access_token: 'new', scope: 'repo,gist' };
  assert.deepEqual((await refreshTokens(settings, client, 'rt', [], NOW)).scopes, ['repo', 'gist']);
});

test('an expiry sent as text is read as seconds, and one that is no positive number as none', async (t) => {
  let answer: object = {};
  provider(t, () => json(answer));
  const expiryOf = async (expires_in: unknown) => {
    answer = { access_token: 'new', expires_in };
    return (await refreshTokens(settings, client, 'rt', [], NOW)).expiresAt;
  };

  assert.deepEqual(await expiryOf('3600'), new Date(NOW.getTime() + 3_600_000));
  assert.deepEqual(await expiryOf(3600), new Date(NOW.getTime() + 3_600_000));
  for (const unusable of ['', 'soon', '-5', '0', 0, null, '1e400', 1e300]) {
    assert.equal(await expiryOf(unusable), null, `expires_in ${JSON.stringify(unusable)}`);
  }
});

test('a refusal carries the provider’s RFC 6749 code, even when it comes with a 200', async (t) => {
  let answer = () => json({ error: 'invalid_grant', error_description: 'token rt revoked' }, 400);
  provider(t, () => answer());

  await assert.rejects(refreshTokens(settings, client, 'rt', [], NOW), (error: OAuthError) => {
    assert.equal(error.code, 'invalid_grant');
    assert.ok(!error.message.includes('rt revoked'), 'never the provider’s free text');
    return true;
  });

  answer = () => json({ error: 'bad_verification_code' });
  await assert.rejects(refreshTokens(settings, client, 'rt', [], NOW), {
    code: 'bad_verification_code',
  });

  // A serializer that writes every field sends `error: null` with a success
  answer = () => json({ access_token: 'at', error: null });
  assert.equal((await refreshTokens(settings, client, 'rt', [], NOW)).accessToken, 'at');
});

test('an unusable answer is refused without repeating it', async (t) => {
  let answer: () => Response = () => new Response('<html>oops</html>', { status: 502 });
  provider(t, () => answer());
  const refresh = () => refreshTokens(settings, client, 'rt', [], NOW);

  await assert.rejects(refresh(), { code: 'http_502' });
  answer = () => json({ error: 'Token at-123 is "bad"' }, 401);
  await assert.rejects(refresh(), { code: 'http_401' });
  answer = () => new Response('access_token=at&token_type=bearer');
  await assert.rejects(refresh(), { code: 'bad_response' });
  // Valid JSON that is not an object: refused, never a TypeError
  for (const body of ['null', '[]', '"at"']) {
    answer = () => new Response(body);
    await assert.rejects(refresh(), { code: 'bad_response' });
  }
  answer = () => new Response('null', { status: 400 });
  await assert.rejects(refresh(), { code: 'http_400' });
  answer = () => json({ token_type: 'bearer' });
  await assert.rejects(refresh(), { code: 'bad_response' });
  // A token that is not printable ASCII would break its header, and the header error repeats it
  for (const access_token of ['at\r\nx-injected: 1', 'at\0', 'jeton-é']) {
    answer = () => json({ access_token });
    await assert.rejects(refresh(), { code: 'bad_response' }, JSON.stringify(access_token));
  }
  answer = () => json({ access_token: 'at', token_type: 'mac' });
  await assert.rejects(refresh(), { code: 'unsupported_token_type' });
});

test('an unreachable or silent provider fails as unreachable', async (t) => {
  mock.method(globalThis, 'fetch', () => Promise.reject(new TypeError('fetch failed')));
  t.after(() => mock.restoreAll());
  await assert.rejects(refreshTokens(settings, client, 'rt', [], NOW), { code: 'unreachable' });
});

test('revocation names the token kind, and a refusal is an error', async (t) => {
  let status = 200;
  const sent = provider(t, () => new Response(null, { status }));
  const revocable = { ...settings, revokeUrl: 'https://provider.test/revoke' };

  await revokeToken(revocable, client, { value: 'rt', hint: 'refresh_token' });
  assert.equal(sent[0]?.url, 'https://provider.test/revoke');
  assert.deepEqual(Object.fromEntries(sent[0].form), {
    token: 'rt',
    token_type_hint: 'refresh_token',
  });

  status = 503;
  await assert.rejects(revokeToken(revocable, client, { value: 'rt', hint: 'refresh_token' }), {
    code: 'http_503',
  });
});
