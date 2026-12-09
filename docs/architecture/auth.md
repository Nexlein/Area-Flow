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

| Question                                                                     | Answer                                                                                                                         |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Account confirmation; what an unconfirmed account can do                     |                                                                                                                                |
| Password storage: algorithm and parameters                                   |                                                                                                                                |
| Session or token given to the clients: format, lifetime, storage, revocation | [Opaque bearer token](#sessions)                                                                                               |
| OIDC providers                                                               |                                                                                                                                |
| Redirects and callbacks on web and Android (state, PKCE)                     |                                                                                                                                |
| Linking an external identity: first login, email already used, unlinking     |                                                                                                                                |
| Scopes requested per Service, and why each                                   |                                                                                                                                |
| Where delegated credentials live, how they are protected                     |                                                                                                                                |
| Refresh, expiry, revocation; hooks when a token stops working                |                                                                                                                                |
| Account deletion: what happens to the credentials                            | Deleted with the account: sessions, Service tokens, workflows and runs cascade ([persistence](persistence-model.md#decisions)) |

A third-party token is never sent to a client and never logged.

## Sessions

Decided in #107. Code: [`server/src/api/auth.ts`](../../server/src/api/auth.ts).

| Aspect     | Choice                                                                                                     |
| ---------- | ---------------------------------------------------------------------------------------------------------- |
| Format     | Random opaque token, sent as `Authorization: Bearer <token>` by web and Android alike                      |
| Storage    | Server: SHA-256 hash only, in a sessions table (#104, #110), so a database leak gives no usable token      |
| Lifetime   | Expiry checked by the session lookup; value set in #110                                                    |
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
