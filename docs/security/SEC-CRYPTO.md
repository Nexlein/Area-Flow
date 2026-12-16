# SEC-CRYPTO: Encryption at rest

**Claim:** a database dump shows no usable Service token, and a token changed in the database is refused, never sent · **Owner:** Nexlein · **Last verified:** 2026-12-09, commit `0cc503e` (#112)

Criteria: [`FEATURES.md`](../subject/FEATURES.md#sec-crypto). Design: [auth: Service accounts](../architecture/auth.md#service-accounts).

## Attack scenario

- **Attacker:** has a copy of the database: a leaked backup, a stolen volume, or read access through another bug. Has neither the server's environment nor its image.
- **Target:** the `Subscription` table: each user's access and refresh tokens on their Services, which act for them unattended.
- **Action:** reads the tokens from the dump and calls the Service as the user; or, with write access, swaps or alters a stored token.
- **Impact without the protection:** every connected account is taken over until the user revokes the app on each Service. A refresh token keeps working after the access token expires.

Sensitive data in the schema ([persistence model](../architecture/persistence-model.md)):

| Data                              | Exposed by a dump                    | Protection                                              |
| --------------------------------- | ------------------------------------ | ------------------------------------------------------- |
| Service access and refresh tokens | Usable as is, until revoked          | Sealed: this note                                       |
| Session and confirmation tokens   | Only their SHA-256: no usable token  | Hashed ([auth](../architecture/auth.md#sessions))       |
| Passwords                         | Argon2id hash: offline guessing only | Hashed ([auth](../architecture/auth.md#local-accounts)) |
| OAuth2 `state` and PKCE verifier  | Useless after 10 min or once used    | Hashed `state`; short lifetime                          |
| Emails, workflows, runs           | Readable                             | Out of scope here (SEC-GDPR)                            |

## Reproduction

Docker Compose, from the repository root, with `TOKEN_ENCRYPTION_KEY` in `.env` ([HOWTOCONTRIBUTE](../../HOWTOCONTRIBUTE.md)). No OAuth2 Service shipped when this was verified (GitHub came with #150), so [`server/scripts/sec-crypto.ts`](../../server/scripts/sec-crypto.ts) stores a demo account with fake tokens through the server's own store, sealer and configuration. `plain` stores it the way the table held tokens before #112, to show what a dump exposed.

```bash
docker compose up -d --build db migrate
# Runs the script in the server image, with the server's environment
docker compose run --rm --no-deps -v ./server/scripts:/app/server/scripts:ro server node server/scripts/sec-crypto.ts plain
docker compose exec db pg_dump -U area -d area --data-only --table='"Subscription"' --column-inserts | grep INSERT
docker compose run --rm --no-deps -v ./server/scripts:/app/server/scripts:ro server node server/scripts/sec-crypto.ts sealed
docker compose exec db pg_dump -U area -d area --data-only --table='"Subscription"' --column-inserts | grep INSERT
docker compose run --rm --no-deps -v ./server/scripts:/app/server/scripts:ro server node server/scripts/sec-crypto.ts open
# Tamper: flip one bit of byte 20 of the stored access token, then open it again
docker compose exec db psql -U area -d area -c "UPDATE \"Subscription\" SET \"accessTokenEncrypted\" = set_byte(\"accessTokenEncrypted\", 20, get_byte(\"accessTokenEncrypted\", 20) # 1) WHERE \"serviceId\" = 'demo';"
docker compose run --rm --no-deps -v ./server/scripts:/app/server/scripts:ro server node server/scripts/sec-crypto.ts open
```

## Observed evidence

Before (`plain`), the dump holds the token's bytes; `xxd -r -p` turns them back into the token:

```text
INSERT INTO public."Subscription" (..., "accessTokenEncrypted", "refreshTokenEncrypted", scopes, ...) VALUES (..., 'demo',
  '\x66616b652d6163636573732d746f6b656e2d666f722d7468652d7365632d63727970746f2d64656d6f',
  '\x66616b652d726566726573682d746f6b656e2d666f722d7468652d7365632d63727970746f2d64656d6f', '{repo,read:user}', ...);
$ echo 66616b652d6163636573732d746f6b656e2d666f722d7468652d7365632d63727970746f2d64656d6f | xxd -r -p
fake-access-token-for-the-sec-crypto-demo
```

## Protection

| Mechanism                                                                                                                                         | Where                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| AES-256-GCM, a random 96-bit IV per seal, 128-bit tag; stored as `[layout 1][key id 1][IV][tag][ciphertext]`                                      | [`sealing.ts`](../../server/src/subscriptions/sealing.ts)                                                              |
| Additional data: the header and the token's place, `<user>/<Service>/access` or `refresh`: a token moved to another row or column does not open   | `sealing.ts`, `tokenPlace` in [`connections.ts`](../../server/src/subscriptions/connections.ts)                        |
| A token that does not open is never sent: the run fails as `not_connected` and the server logs a warning, without the value                       | [`credentials.ts`](../../server/src/subscriptions/credentials.ts)                                                      |
| A webhook URL a connection gives (Discord) holds a secret: sealed the same way, at its own place `<user>/<Service>/webhook`; a node never sees it | `sealing.ts`, `createWebhooks` in [`credentials.ts`](../../server/src/subscriptions/credentials.ts), `webhook.test.ts` |
| The key: `TOKEN_ENCRYPTION_KEY`, 32 random bytes in base64, read from the environment; the server refuses to start without a valid one            | [`config.ts`](../../server/src/config.ts); Compose passes it from `.env`, never a default                              |
| Tokens are read only by the server: no route returns one, and the token columns are selected only where a token is used                           | [`store.ts`](../../server/src/subscriptions/store.ts), [`api/subscriptions.ts`](../../server/src/api/subscriptions.ts) |

Key provisioning: generated once per machine into `.env`, as in the [setup](../../HOWTOCONTRIBUTE.md). The key is not in the repository, the image or the database; `.env` is gitignored and gitleaks scans every commit.

## Verification

After `sealed`, the same dump shows the header `01 01`, then random bytes; the same token sealed twice never gives the same bytes:

```text
'\x0101b3d23fd69bb4c5caaf1f54a5aae84ef8a2d9bb08a2697b7ed568596beaff7b7037ba863f577efb1cdabab0d8156ce42778ea9962d1c5440b4d78eeaea4fba55571ba62f41b',
'\x01014467604e37b537729c4bad8b46cea5390f4959eeeb7f37c660a65e93def843c4f86c5e34d43ee94ef2d46199298d234bdcedb0232ee3ecedc990255e355b0e6157abe9b0a44f'
```

| Step                              | Output                                                              |
| --------------------------------- | ------------------------------------------------------------------- |
| `open` with the server's key      | `access token: opens`: the scenario ran, the key is right           |
| `open` after the one-bit change   | `access token: refused (a stored token failed its integrity check)` |
| `open` with another key in `.env` | `access token: refused (...)`, same message                         |

Automated: [`sealing.test.ts`](../../server/test/sealing.test.ts) flips every byte of a sealed token, moves it to another place, and opens it with another key; [`credentials.test.ts`](../../server/test/credentials.test.ts) checks that a tampered token is never sent to the Service.

## Limits

| Not covered                                                      | Why, or what covers it                                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| An attacker with the server's environment (the key) and the dump | Out of this claim: the key lives with the server process. A KMS would move it out (not planned)                                                                                                                                                                                                  |
| Key rotation is not built                                        | The header keeps a key id for it. Today a new key makes every stored token refuse to open: runs fail as `not_connected`, the rows stay listed, and each user connects again, which overwrites the row. Planned: a second variable for the old key, opened on read, sealed again with the new one |
| The demo account comes from a script, not a real provider        | No OAuth2 Service shipped when this was verified; the script uses the server's own store, sealer and configuration                                                                                                                                                                               |
| Logs of a full AREA run hold no token                            | Partly: the code reaches the server in a request body, which is not logged, and provider errors carry only an error code. To check on a full run once a Service ships                                                                                                                            |
| A tampered row stays listed as connected on the Services page    | The run fails as `not_connected`, which tells the user to connect again                                                                                                                                                                                                                          |
