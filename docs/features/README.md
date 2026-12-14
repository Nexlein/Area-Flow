# Selected features: where each criterion is observed

A feature counts only when every criterion is observable; the evaluator may pick any row and ask for it live. Selection: [`../plan/features-selection.md`](../plan/features-selection.md) · criteria: [`../subject/FEATURES.md`](../subject/FEATURES.md).

## Progress

MVP target: at least one third of the selected points observably advanced.

| Feature                                        | Difficulty | Owner      | Criteria observable | Status                                                                |
| ---------------------------------------------- | ---------- | ---------- | ------------------- | --------------------------------------------------------------------- |
| [SEC-CRYPTO](#sec-crypto-encryption-at-rest)   | 2          | Nexlein    | 4 / 6               | In progress (MVP part, #112)                                          |
| [SYS-SECRETS](#sys-secrets-secrets-management) | 1          | Quinceyyyy | 5 / 5               | Met for today's secrets; checked again with each OAuth2 Service's app |

## Template (one section per feature)

### ID: Topic

**Owner:** name · **Need in our product:** one line · **Design:** ADR or doc · **SEC evidence:** link

| Criterion | Observed in (test, command, screen, document) | Status |
| --------- | --------------------------------------------- | ------ |

**Limits:** what it does not cover.

### SEC-CRYPTO: Encryption at rest

**Owner:** Nexlein · **Need in our product:** we store third-party tokens that act for users unattended · **Design:** [auth: Service accounts](../architecture/auth.md#service-accounts) · **SEC evidence:** [SEC-CRYPTO.md](../security/SEC-CRYPTO.md)

| Criterion                                                                 | Observed in (test, command, screen, document)                                                         | Status  |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------- |
| What a dump exposed before encryption; the sensitive data                 | [Observed evidence](../security/SEC-CRYPTO.md#observed-evidence), `sec-crypto.ts plain`               | Done    |
| Tokens encrypted with an authenticated cipher; ciphertext in the database | [Verification](../security/SEC-CRYPTO.md#verification), `pg_dump`                                     | Done    |
| The key outside source, repository and database; provisioning documented  | [Protection](../security/SEC-CRYPTO.md#protection), `.env`                                            | Done    |
| No token in the logs of a full AREA run                                   | Callback code in a request body, provider errors as codes only; full run once an OAuth2 Service ships | Partial |
| Key rotation documented, with the data under the previous key             | [Limits](../security/SEC-CRYPTO.md#limits): today's behaviour; rotation not built                     | Partial |
| A tampered token is detected and refused                                  | `sec-crypto.ts open` after a one-byte change; `sealing.test.ts`, `credentials.test.ts`                | Done    |

**Limits:** see [SEC-CRYPTO limits](../security/SEC-CRYPTO.md#limits).

### SYS-SECRETS: Secrets management

**Owner:** Quinceyyyy · **Need in our product:** the database password, SMTP credentials, and soon OAuth client secrets and users' Service tokens must never reach the repository, an image or a log · **Design:** [`HOWTOCONTRIBUTE.md` § 1](../../HOWTOCONTRIBUTE.md#1-setup), [`server/src/logger.ts`](../../server/src/logger.ts) · **SEC evidence:** none (a SYS feature)

| Criterion                                                               | Observed in (test, command, screen, document)                                                                                                                                                                                                                                                  | Status |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Secret scanning over current content and history is clean               | CI job "Secret scan (gitleaks)" in [`ci.yml`](../../.github/workflows/ci.yml), over the full history (`fetch-depth: 0`), with [`.gitleaks.toml`](../../.gitleaks.toml); the `pre-commit` hook scans each commit and refuses any `.env` file                                                    | Met    |
| A complete `.env.example` documents every variable                      | [`.env.example`](../../.env.example) (Compose and server), [`client/.env.example`](../../client/.env.example) (Vite): each variable described, each placeholder harmless                                                                                                                       | Met    |
| A fresh clone configured from the example file starts a running product | `git clone …`, `cp -n .env.example .env`, generate `TOKEN_ENCRYPTION_KEY` ([`HOWTOCONTRIBUTE.md` § 1](../../HOWTOCONTRIBUTE.md#1-setup)), `docker compose up --build`: Compose refuses to start without `.env` or the key (`POSTGRES_PASSWORD`, `WEB_URL` and `TOKEN_ENCRYPTION_KEY` required) | Met    |
| Secrets reach containers through the environment, never files or images | [`compose.yaml`](../../compose.yaml) `environment:` from `.env`; [`.dockerignore`](../../.dockerignore) keeps every `.env*` out of the images                                                                                                                                                  | Met    |
| No secret appears in any service log                                    | Every server log line is scrubbed ([`logger.ts`](../../server/src/logger.ts)); [`server/test/logger.test.ts`](../../server/test/logger.test.ts) greps a full run; live: `docker compose logs \| grep -F <secret>` after the flow below                                                         | Met    |

Live check for the last criterion: register, confirm, log in and log out with a password and token you choose, then `docker compose logs | grep -F -e '<password>' -e '<token>' -e "$(grep ^POSTGRES_PASSWORD .env | cut -d= -f2)"` prints nothing.

**Limits:** the scrub works on patterns (fields and query values whose name holds `token`, `secret`, `passw`, `api_key`, `cookie`, `authorization` or `code_verifier` in any case or separator, also in JSON escaped inside a message; OAuth `code` and `state` after `?` or `&`; `Bearer` and `Basic` credentials; URL passwords), each in linear time since the request URL is logged before auth: a secret logged under an innocent name in free text would pass, and a log field named like a secret is redacted even when it holds none (`kind`, not `token`, for a token's kind), so code still logs hosts and names, never values. PostgreSQL and Mailpit write their own logs, which the scrub does not see; neither logs a password, and Mailpit's inbox holds the confirmation links by design (it stands in for the user's mailbox). The token encryption key (S1, #112) is in `.env.example`, the one value each clone generates; each OAuth2 Service's client ID and secret join it with that Service.
