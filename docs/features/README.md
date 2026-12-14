# Selected features: where each criterion is observed

A feature counts only when every criterion is observable; the evaluator may pick any row and ask for it live. Selection: [`../plan/features-selection.md`](../plan/features-selection.md) · criteria: [`../subject/FEATURES.md`](../subject/FEATURES.md).

## Progress

MVP target: at least one third of the selected points observably advanced.

| Feature                                        | Difficulty | Owner      | Criteria observable | Status                                                                   |
| ---------------------------------------------- | ---------- | ---------- | ------------------- | ------------------------------------------------------------------------ |
| [SYS-SECRETS](#sys-secrets-secrets-management) | 1          | Quinceyyyy | 5 / 5               | Met for today's secrets; checked again when S1 (#112) adds OAuth secrets |

## SYS-SECRETS: Secrets management

**Owner:** Quinceyyyy · **Need in our product:** the database password, SMTP credentials, and soon OAuth client secrets and users' Service tokens must never reach the repository, an image or a log · **Design:** [`HOWTOCONTRIBUTE.md` § 1](../../HOWTOCONTRIBUTE.md#1-setup), [`server/src/logger.ts`](../../server/src/logger.ts) · **SEC evidence:** none (a SYS feature)

| Criterion                                                               | Observed in (test, command, screen, document)                                                                                                                                                                                               | Status |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Secret scanning over current content and history is clean               | CI job "Secret scan (gitleaks)" in [`ci.yml`](../../.github/workflows/ci.yml), over the full history (`fetch-depth: 0`), with [`.gitleaks.toml`](../../.gitleaks.toml); the `pre-commit` hook scans each commit and refuses any `.env` file | Met    |
| A complete `.env.example` documents every variable                      | [`.env.example`](../../.env.example) (Compose and server), [`client/.env.example`](../../client/.env.example) (Vite): each variable described, each placeholder harmless                                                                    | Met    |
| A fresh clone configured from the example file starts a running product | `git clone …`, `cp .env.example .env`, `docker compose up --build`: Compose refuses to start without `.env` (`POSTGRES_PASSWORD` and `WEB_URL` required)                                                                                    | Met    |
| Secrets reach containers through the environment, never files or images | [`compose.yaml`](../../compose.yaml) `environment:` from `.env`; [`.dockerignore`](../../.dockerignore) keeps every `.env*` out of the images                                                                                               | Met    |
| No secret appears in any service log                                    | Every server log line is scrubbed ([`logger.ts`](../../server/src/logger.ts)); [`server/test/logger.test.ts`](../../server/test/logger.test.ts) greps a full run; live: `docker compose logs \| grep -F <secret>` after the flow below      | Met    |

Live check for the last criterion: register, confirm, log in and log out with a password and token you choose, then `docker compose logs | grep -F -e '<password>' -e '<token>' -e "$(grep ^POSTGRES_PASSWORD .env | cut -d= -f2)"` prints nothing.

**Limits:** the scrub works on patterns (secret-named fields, `Bearer`, URL passwords, secret-named query values): a secret logged under an innocent name in free text would pass, so code still logs hosts and names, never values. PostgreSQL and Mailpit write their own logs, which the scrub does not see; neither logs a password, and Mailpit's inbox holds the confirmation links by design (it stands in for the user's mailbox). OAuth client secrets and the token encryption key arrive with S1 (#112), each to be added to `.env.example`.

## Template (one section per feature)

### ID: Topic

**Owner:** name · **Need in our product:** one line · **Design:** ADR or doc · **SEC evidence:** link

| Criterion | Observed in (test, command, screen, document) | Status |
| --------- | --------------------------------------------- | ------ |

**Limits:** what it does not cover.
