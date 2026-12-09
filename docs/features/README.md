# Selected features: where each criterion is observed

A feature counts only when every criterion is observable; the evaluator may pick any row and ask for it live. Selection: [`../plan/features-selection.md`](../plan/features-selection.md) · criteria: [`../subject/FEATURES.md`](../subject/FEATURES.md).

## Progress

MVP target: at least one third of the selected points observably advanced.

| Feature                                      | Difficulty | Owner   | Criteria observable | Status                       |
| -------------------------------------------- | ---------- | ------- | ------------------- | ---------------------------- |
| [SEC-CRYPTO](#sec-crypto-encryption-at-rest) | 2          | Nexlein | 4 / 6               | In progress (MVP part, #112) |

## Template (one section per feature)

### ID: Topic

**Owner:** name · **Need in our product:** one line · **Design:** ADR or doc · **SEC evidence:** link

| Criterion | Observed in (test, command, screen, document) | Status |
| --------- | --------------------------------------------- | ------ |

**Limits:** what it does not cover.

### SEC-CRYPTO: Encryption at rest

**Owner:** Nexlein · **Need in our product:** we store third-party tokens that act for users unattended · **Design:** [auth: Service accounts](../architecture/auth.md#service-accounts) · **SEC evidence:** [SEC-CRYPTO.md](../security/SEC-CRYPTO.md)

| Criterion                                                                 | Observed in (test, command, screen, document)                                                         | Status   |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------- |
| What a dump exposed before encryption; the sensitive data                 | [Observed evidence](../security/SEC-CRYPTO.md#observed-evidence), `sec-crypto.ts plain`               | Done     |
| Tokens encrypted with an authenticated cipher; ciphertext in the database | [Verification](../security/SEC-CRYPTO.md#verification), `pg_dump`                                     | Done     |
| The key outside source, repository and database; provisioning documented  | [Protection](../security/SEC-CRYPTO.md#protection), `.env`                                            | Done     |
| No token in the logs of a full AREA run                                   | Callback code in a request body, provider errors as codes only; full run once an OAuth2 Service ships | Partial  |
| Key rotation documented, with the data under the previous key             | [Limits](../security/SEC-CRYPTO.md#limits): today's behaviour; rotation not built                     | Not done |
| A tampered token is detected and refused                                  | `sec-crypto.ts open` after a one-byte change; `sealing.test.ts`, `credentials.test.ts`                | Done     |

**Limits:** see [SEC-CRYPTO limits](../security/SEC-CRYPTO.md#limits).
