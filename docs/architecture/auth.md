# Authentication and delegated access

The subject asks us to document identity linking and the lifecycle of delegated credentials. OIDC = login (who the user is); OAuth 2.0 = subscriptions (what we may do in a Service).

Subscribing to a Service, the flow every hook relies on:

```mermaid
sequenceDiagram
  actor U as User
  participant C as Web or Android client
  participant S as Server
  participant P as Service (OAuth2)
  U->>C: Subscribe to the Service
  C->>S: Start subscription
  S-->>C: Redirect to the Service consent page
  U->>P: Grants the scopes
  P-->>S: Callback with an authorization code
  S->>P: Exchange the code for tokens
  S->>S: Store the delegated credentials
  Note over S,P: Hooks later call the Service with these credentials, no client open
```

## Decisions

| Question                                                                     | Answer                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account confirmation; what an unconfirmed account can do                     | [Emailed link, 24 h, single use; no login before it](#local-accounts)                                                                                                                                                           |
| Password storage: algorithm and parameters                                   | [Argon2id, 19 MiB, 2 passes, 1 lane](#local-accounts)                                                                                                                                                                           |
| Session or token given to the clients: format, lifetime, storage, revocation | [Opaque bearer token](#sessions)                                                                                                                                                                                                |
| OIDC providers                                                               |                                                                                                                                                                                                                                 |
| Redirects and callbacks on web and Android (state, PKCE)                     | [Web: the provider returns to the web client, which completes signed in; `state` single use, 10 min; PKCE S256](#service-accounts). Android: Final                                                                              |
| Linking an external identity: first login, email already used, unlinking     |                                                                                                                                                                                                                                 |
| Scopes requested per Service, and why each                                   | GitHub: `public_repo`, the narrowest that writes to a repository ([why](../plan/features-selection.md#first-oauth2-service)). Discord: `guilds` to list the user's servers, `webhook.incoming` to post in the channel they pick |
| Where delegated credentials live, how they are protected                     | [`Subscription` table, AES-256-GCM, key from the environment](#service-accounts) ([SEC-CRYPTO](../security/SEC-CRYPTO.md))                                                                                                      |
| Refresh, expiry, revocation; hooks when a token stops working                | [Refreshed 60 s before expiry; a dead token disconnects the account; runs fail as `not_connected`](#service-accounts)                                                                                                           |
| Account deletion: what happens to the credentials                            | Deleted with the account: sessions, Service tokens, workflows and runs cascade ([persistence](persistence-model.md#decisions))                                                                                                  |

A third-party token is never sent to a client and never logged: code logs hosts and names, not values, and every server log line is scrubbed of tokens, passwords and keys all the same ([`server/src/logger.ts`](../../server/src/logger.ts), SYS-SECRETS in [`docs/features/`](../features/README.md#sys-secrets-secrets-management)).

## Local accounts

Decided in #110. Code: [`server/src/api/accounts.ts`](../../server/src/api/accounts.ts), [`server/src/accounts/`](../../server/src/accounts/).

```mermaid
sequenceDiagram
  actor U as User
  participant W as Web client
  participant S as Server
  participant M as Mail (Mailpit in Compose)
  U->>W: Email and password
  W->>S: POST /auth/register
  S->>S: Argon2id hash; account and link stored, token as SHA-256
  S->>M: Link WEB_URL/confirm?token=…
  S-->>W: 202, the same whether or not the email was taken
  U->>W: Opens the link
  W->>S: POST /auth/confirm {token}
  S-->>W: 204, or 410 if unknown, used or expired
  W->>S: POST /auth/login
  S-->>W: 200 {token, expiresAt}; 403 EMAIL_NOT_CONFIRMED before confirming
```

| Aspect                   | Choice                                                                                                                                                                                       | Why                                                                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Password hash            | Argon2id, 19 MiB, 2 passes, 1 lane, 16-byte salt, stored as a PHC string (`$argon2id$v=19$m=…`)                                                                                              | OWASP's first choice; built into Node 26, no dependency; parameters read back from each hash                                            |
| Password rules           | 8 to 128 characters, nothing else                                                                                                                                                            | NIST SP 800-63B: length, no composition rules; the maximum bounds the hashing work                                                      |
| Email                    | Stored in lower case                                                                                                                                                                         | `Ada@x.com` and `ada@x.com` are one account                                                                                             |
| Register, email taken    | Same 202. Unconfirmed: another link, earlier ones kept, each confirming its own password. Confirmed: nothing changes, no email                                                               | The API does not tell who has an account; only the inbox owner can confirm, and registering again never changes a password already sent |
| Confirmation link        | Opens the web client's `/confirm` page (#115), which posts the token; 24 h, single use, deleted when used                                                                                    | A page the user can read, not raw JSON                                                                                                  |
| Login, wrong credentials | 401 `INVALID_CREDENTIALS`, same for an unknown email, which is checked against a decoy hash                                                                                                  | Neither the answer nor its timing tells which emails exist                                                                              |
| Login, unconfirmed       | 403 `EMAIL_NOT_CONFIRMED`, only after the right password                                                                                                                                     | Tells the owner what to do, and nobody else anything                                                                                    |
| Mail                     | SMTP through nodemailer to `SMTP_URL`; a failure answers 503 `MAIL_UNAVAILABLE` and logs the error code, not the address                                                                     | Same code for Mailpit and a real relay; registering again resends                                                                       |
| Clean-up                 | Links deleted when used (and the account's others with it) or expired; a user's expired sessions deleted at their next login                                                                 | No timer to run; a leftover row is a hash past its expiry, of no use                                                                    |
| Request limits           | Per client address, in a one-minute window: 10 on each of register, confirm and login, 300 on every other route (`server/src/api/limits.ts`). Past it: 429 `RATE_LIMITED` with `retry-after` | Bounds online guessing of passwords and link tokens; the window ends by itself, so nobody is locked out for good                        |

| Cost or limit                                                                                                           | How we survive it                                                                              |
| ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Limits count in memory, per address: a restart resets them, and people behind one address share them                    | One server instance; a shared store (`@fastify/rate-limit` takes Redis) if there are ever more |
| A confirmed email answers register a little faster (no email sent)                                                      | —                                                                                              |
| An account never confirmed stays in the database                                                                        | —                                                                                              |
| Someone who registers your unconfirmed email sends you a second link; if you open theirs, their password is the one set | Confirming asks for the password at the Final, so the owner proves which one is theirs         |
| A lost password cannot be reset                                                                                         | —                                                                                              |

## Sessions

Decided in #107, lifetime in #110. Code: [`server/src/api/auth.ts`](../../server/src/api/auth.ts).

| Aspect     | Choice                                                                                                     |
| ---------- | ---------------------------------------------------------------------------------------------------------- |
| Format     | Random opaque token (256 bits), sent as `Authorization: Bearer <token>` by web and Android alike           |
| Storage    | Server: SHA-256 hash only, in the `Session` table, so a database leak gives no usable token                |
| Lifetime   | 7 days from login, not extended by use; the lookup ignores an expired session                              |
| Revocation | Logout deletes the row: effective on the next request                                                      |
| Guard      | Every route is protected unless it sets `config: { public: true }`; checked at `onRequest`, before parsing |
| Failure    | `401 UNAUTHENTICATED` with `WWW-Authenticate: Bearer`                                                      |

| Option rejected for this project | Why                                                                                             |
| -------------------------------- | ----------------------------------------------------------------------------------------------- |
| HttpOnly cookie (web) + bearer   | Two paths in the guard; the cookie needs CORS credentials and CSRF protection on another origin |
| JWT signed with `jose`           | Logout cannot revoke it before expiry without a denylist, which brings the table back           |

| Cost or limit                                                       | How we survive it                                                            |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| The web client keeps the token in JavaScript storage: XSS steals it | No HTML injection in the client (Solid escapes text); short session lifetime |
| One database read per request                                       | Indexed by hash; cache only if a measurement asks for it                     |

## Service accounts

The lifecycle of delegated credentials (OAuth 2.0, [RFC 6749](https://www.rfc-editor.org/rfc/rfc6749)), decided in #112. Code: [`server/src/subscriptions/`](../../server/src/subscriptions/), routes in [`api/subscriptions.ts`](../../server/src/api/subscriptions.ts). A Service opts in with `auth: { kind: 'oauth2', authorizeUrl, tokenUrl, revokeUrl?, scopes, clientAuth? }`; its app comes from `OAUTH_<SERVICE>_CLIENT_ID` and `_CLIENT_SECRET`, and the server refuses to start without them.

```mermaid
sequenceDiagram
  actor U as User
  participant C as Web client
  participant S as Server
  participant P as Service (OAuth2)
  C->>S: POST /services/{service}/connect (session)
  S->>S: Store SHA-256(state), owner, PKCE verifier, 10 min
  S-->>C: { url }: consent page, with state and code_challenge
  C->>P: Opens the URL
  U->>P: Grants the scopes
  P-->>C: Redirect to WEB_URL/services/{service}/callback?state&code
  C->>S: POST /services/{service}/callback { state, code | error } (session)
  S->>S: Take the state: once, unexpired, same Service, same user
  S->>P: Code + PKCE verifier + client secret
  P-->>S: Access token, refresh token, expiry, scopes
  S->>S: Seal both tokens, store them for the caller
  S-->>C: 204
```

| Stage      | Choice                                                                                                                                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Start      | `state`: 256 random bits; the server keeps its SHA-256 with the owner, the Service and the PKCE verifier ([RFC 7636](https://www.rfc-editor.org/rfc/rfc7636), S256) in `OAuthState`, 10 min. Starting again replaces the user's earlier link for that Service and removes their expired ones     |
| Callback   | The provider returns to the web client's page, which posts `state` and `code` signed in. A `state` started by another user is refused: a consent link an attacker sends a victim never connects the victim's account to the attacker's ([RFC 9700](https://www.rfc-editor.org/rfc/rfc9700) §4.7) |
| Refused    | Unknown, used, expired, other-Service or other-user `state` → 400 `STATE_INVALID`; the user declined → 400 `ACCESS_DENIED`; another provider error, no code, or the code refused → 502 `CONNECTION_FAILED`. The `state` is used up in each of these cases                                        |
| Storage    | `Subscription`, one per (user, Service): both tokens sealed with AES-256-GCM, scopes granted, expiry ([SEC-CRYPTO](../security/SEC-CRYPTO.md)). Connecting again replaces the row                                                                                                                |
| Use        | `ctx.fetch` adds `Authorization: Bearer` for the workflow's owner, after checking the URL is one of the Service's `origins`, and replaces the node's own header; a redirect to another origin, even one of the Service's, drops it, as browsers do. A node never holds a token                   |
| Refresh    | 60 s before expiry, once per account at a time; a new refresh token replaces the old one, else the old one stays. The new pair is written with up to 3 tries in a row: a provider that rotates refresh tokens has already voided the stored one                                                  |
| Dead token | The provider answers `invalid_grant` (GitHub: `bad_refresh_token`), or a token with no refresh token reaches its expiry: the account is disconnected and the run fails as `not_connected`; a trigger keeps polling and resumes once the user connects again                                      |
| Tampered   | A token that fails its integrity check is never sent: the run fails as `not_connected`, and the server logs the Service, never the value                                                                                                                                                         |
| Disconnect | `DELETE /subscriptions/{service}` deletes the row first, then revokes the refresh token, else the access token, at the provider ([RFC 7009](https://www.rfc-editor.org/rfc/rfc7009)) when it has a `revokeUrl`. A failed revocation is logged; the account stays disconnected                    |
| Logs       | No token, `code` or `state` is logged: `code` and `state` reach the server in a request body, which Fastify does not log; provider errors keep only their error code. The web client removes them from its address bar                                                                           |
| Webhook    | A provider may also give a webhook URL at the code exchange (`auth.webhook`): it must start with the declared prefix, is sealed like a token and kept across refreshes. A node calls it through `ctx.webhook` and never sees it. Disconnecting deletes it at the provider                        |

| Option rejected for this project                                     | Why                                                                                                                              |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Public callback on the server, `state` bound to the user server-side | Whoever completes the flow is not checked: a victim granting the attacker's link connects the victim's account to the attacker's |
| `state` in a cookie on the server's origin                           | The connection starts with a cross-origin `fetch` from the web client: the cookie needs CORS credentials and `SameSite=None`     |
| One OAuth library (`openid-client`, `simple-oauth2`)                 | A dependency for four requests; GitHub-like providers bend the standard (error with a 200, comma scopes)                         |
| Refresh in a background job                                          | Refreshing on use costs one request only when the token is needed, with no scheduler                                             |

| Cost or limit                                                                                | How we survive it                                                                                                                                       |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Single-flight refresh holds within one server process                                        | One process today. A second one: a refresh racing on a rotated token gets `invalid_grant`, sees the row changed and keeps the account                   |
| Key rotation is not built                                                                    | See [SEC-CRYPTO limits](../security/SEC-CRYPTO.md#limits)                                                                                               |
| A database down through the 3 tries loses a rotated refresh token                            | The run fails; the next refresh gets `invalid_grant` and disconnects the account, which the user connects again                                         |
| Revoking the refresh token may leave the access token valid until it expires (RFC 7009 §2.1) | Access tokens are short-lived at most providers; the user can also revoke the app on the provider's page                                                |
| The web client needs a callback page that posts the query and clears it from the address bar | [`ServiceCallback.tsx`](../../client/src/web/screens/ServiceCallback.tsx), next to the Services screen; Android at the Final, with its own redirect URI |
