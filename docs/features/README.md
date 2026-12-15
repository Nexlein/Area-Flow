# Selected features: where each criterion is observed

A feature counts only when every criterion is observable; the evaluator may pick any row and ask for it live. Selection: [`../plan/features-selection.md`](../plan/features-selection.md) · criteria: [`../subject/FEATURES.md`](../subject/FEATURES.md).

## Progress

MVP target: at least one third of the selected points observably advanced.

| Feature                                           | Difficulty | Owner      | Criteria observable | Status                                                                   |
| ------------------------------------------------- | ---------- | ---------- | ------------------- | ------------------------------------------------------------------------ |
| [ENG-ADR](#eng-adr-architecture-decision-records) | 1          | —          | 4 / 5               | Advanced: the last criterion is oral, at the defense                     |
| [ENG-EXT](#eng-ext-extensible-connectors)         | 2          | —          | 4 / 5               | Advanced: adding a node from the guide is not rehearsed yet              |
| [SEC-CRYPTO](#sec-crypto-encryption-at-rest)      | 2          | Nexlein    | 4 / 6               | Advanced (MVP part, #112)                                                |
| [SYS-SECRETS](#sys-secrets-secrets-management)    | 1          | Quinceyyyy | 5 / 5               | Met for today's secrets; checked again with each OAuth2 Service's app    |
| [SEC-AUTH](#sec-auth-authentication-hardening)    | 2          | —          | 3 / 8               | Advanced: request limits; login callback, mobile and attempt log: Final  |
| SEC-DEPS                                          | 1          | —          | 1 / 5               | Started: Dependabot, CodeQL, one accepted finding; no blocking threshold |
| SYS-HEALTH                                        | 1          | —          | 0 / 5               | Final: `/health` is a liveness probe only                                |
| ENG-RETRY                                         | 2          | —          | 0 / 7               | Final: each step gets an idempotency key, nothing retries yet            |

**At the MVP:** 8 of the 12 points advanced (ENG-ADR, ENG-EXT, SEC-CRYPTO, SYS-SECRETS, SEC-AUTH), against a target of 4; 1 delivered (SYS-SECRETS). Owners marked —: to be set by the team.

## Template (one section per feature)

### ID: Topic

**Owner:** name · **Need in our product:** one line · **Design:** ADR or doc · **SEC evidence:** link

| Criterion | Observed in (test, command, screen, document) | Status |
| --------- | --------------------------------------------- | ------ |

**Limits:** what it does not cover.

### SEC-CRYPTO: Encryption at rest

**Owner:** Nexlein · **Need in our product:** we store third-party tokens that act for users unattended · **Design:** [auth: Service accounts](../architecture/auth.md#service-accounts) · **SEC evidence:** [SEC-CRYPTO.md](../security/SEC-CRYPTO.md)

| Criterion                                                                 | Observed in (test, command, screen, document)                                                                 | Status  |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------- |
| What a dump exposed before encryption; the sensitive data                 | [Observed evidence](../security/SEC-CRYPTO.md#observed-evidence), `sec-crypto.ts plain`                       | Done    |
| Tokens encrypted with an authenticated cipher; ciphertext in the database | [Verification](../security/SEC-CRYPTO.md#verification), `pg_dump`                                             | Done    |
| The key outside source, repository and database; provisioning documented  | [Protection](../security/SEC-CRYPTO.md#protection), `.env`                                                    | Done    |
| No token in the logs of a full AREA run                                   | Callback code in a request body, provider errors as codes only; a full run with GitHub (#150) not checked yet | Partial |
| Key rotation documented, with the data under the previous key             | [Limits](../security/SEC-CRYPTO.md#limits): today's behaviour; rotation not built                             | Partial |
| A tampered token is detected and refused                                  | `sec-crypto.ts open` after a one-byte change; `sealing.test.ts`, `credentials.test.ts`                        | Done    |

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

### ENG-ADR: Architecture decision records

**Owner:** — · **Need in our product:** every member defends the decisions orally · **Design:** [ADR index](../adr/README.md), [template](../adr/0000-template.md) · **SEC evidence:** none (an ENG feature)

| Criterion                                                           | Observed in (test, command, screen, document)                                                                                                                                               | Status |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| At least three significant ADRs, one on the engine, each saying why | [ADRs 0001 to 0007](../adr/README.md), "Why a record" in each; engine: [0005](../adr/0005-workflow-engine-node-contract.md)                                                                 | Done   |
| Context, real alternatives, decision, accepted consequences         | Each ADR's sections; [0005](../adr/0005-workflow-engine-node-contract.md) compares three engines                                                                                            | Done   |
| Alternatives rejected for this project                              | The "For this project" column of each Alternatives table                                                                                                                                    | Done   |
| Dated, with a status; a superseded one points to its replacement    | Status and date line of each ADR. None is superseded yet; [0002](../adr/0002-frontend-solid-capacitor.md) History already points to the proposed [0007](../adr/0007-android-capacitor-9.md) | Done   |
| Any member says what the product would be under a rejected option   | At the defense                                                                                                                                                                              | To do  |

**Limits:** ADRs 0005, 0006 and 0007 are still Proposed: the team accepts them.

### ENG-EXT: Extensible connectors

**Owner:** — · **Need in our product:** four people add Services, Actions and REActions in parallel without touching the engine · **Design:** [ADR 0005](../adr/0005-workflow-engine-node-contract.md) · **SEC evidence:** none (an ENG feature)

| Criterion                                                           | Observed in (test, command, screen, document)                                                                                                                                                             | Status  |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| One documented interface for validation and execution               | [`contract.ts`](../../server/src/engine/contract/contract.ts) (`defineAction`, `defineReaction`); `contract.test.ts`                                                                                      | Done    |
| Registered at startup, isolated, no dynamic loading                 | [`services/index.ts`](../../server/src/services/index.ts) (static imports); `registry.test.ts` "a Service or a node declared twice stops startup"                                                         | Done    |
| The last node type did not change the engine                        | `git show --stat 14d73d4` (Timer): only `services/timer/` and its line in `services/index.ts`, plus the generated code map; `0605ab5` (GitHub) also adds its test and its app variables in `compose.yaml` | Done    |
| A reproducible procedure; a trivial node added at the defense       | [`HOWTOCONTRIBUTE.md` "Server: add a workflow node type"](../../HOWTOCONTRIBUTE.md#server-add-a-workflow-node-type)                                                                                       | Partial |
| A new node appears in `about.json`, no second catalogue, same shape | `about.test.ts` "every registered Action and REAction is listed, with no second catalogue"                                                                                                                | Done    |

**Limits:** nobody has added a node from the guide end to end yet: rehearse it before the defense.

### SEC-AUTH: Authentication hardening

**Owner:** — · **Need in our product:** the login form and the callbacks are the first attack surface · **Design:** [auth](../architecture/auth.md) · **SEC evidence:** none yet

| Criterion                                                                   | Observed in (test, command, screen, document)                                                                                                               | Status  |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Exact redirect allow list, who controls it; a close target rejected         | Service connection only: the server builds `redirect_uri` from `WEB_URL`; no login callback (OIDC at the Final)                                             | Partial |
| An unsolicited or replayed callback rejected                                | Service connection only: `subscriptions.test.ts` "a callback with an unknown, reused, expired or missing state connects nothing"                            | Partial |
| Code interception mitigated, mechanism and limits explained                 | Service connection only: PKCE S256 ([auth: Service accounts](../architecture/auth.md#service-accounts))                                                     | Partial |
| Same protections on the mobile login                                        | —                                                                                                                                                           | Final   |
| Registration and login rate limited, limits documented                      | [auth: Local accounts](../architecture/auth.md#local-accounts) "Request limits"; [`limits.ts`](../../server/src/api/limits.ts)                              | Done    |
| Over a limit: dedicated status and retry signal, attack loop replayed       | `rate-limit.test.ts` "login answers 429 RATE_LIMITED with a retry signal past its limit"; the test replays the loop: 11 logins from one address in a minute | Done    |
| Never locked out for good, recovery stated                                  | [auth: Local accounts](../architecture/auth.md#local-accounts): the one-minute window ends by itself                                                        | Done    |
| Limited attempts recorded (address, time), two attack indicators documented | —                                                                                                                                                           | Final   |

**Limits:** counters live in memory and per address, so a restart resets them and clients behind one address share them.
