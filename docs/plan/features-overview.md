<!-- Working overview of the 24 additional features, one line each by domain, to prepare the selection in features-selection.md. -->

# Additional features: overview

One line per feature, to prepare the selection. Acceptance criteria: [`../subject/FEATURES.md`](../subject/FEATURES.md) (the PDF wins). Selection and rationale: [`features-selection.md`](features-selection.md). Rules: D ≥ 8, ⅓ of the selection with observable progress at the MVP, chosen against the team's weaknesses.

"Builds on" names the common base work it extends; "In place" is what the repository already has on 2026-12-07.

The catalogue by domain, with each difficulty (D):

```mermaid
mindmap
  root((24 features · D 50))
    AI · D 12
      AI-NODE · 3
      AI-EVAL · 2 · requires AI-NODE
      AI-GUARD · 2
      AI-MULTIMODAL · 2
      AI-PROMPT · 1
      AI-REVIEW · 2
    ENG · D 13
      ENG-ADMIN · 2
      ENG-ADR · 1
      ENG-ASYNC · 3
      ENG-EXT · 2
      ENG-RETRY · 2
      ENG-TEMPLATES · 3
    SEC · D 13
      SEC-AUTH · 2
      SEC-CRYPTO · 2
      SEC-DEPS · 1
      SEC-GDPR · 2
      SEC-SSRF · 2
      SEC-THREAT · 3
    SYS · D 12
      SYS-BACKUP · 2
      SYS-HEALTH · 1
      SYS-K8S · 3
      SYS-OBS · 3
      SYS-RELEASE · 2
      SYS-SECRETS · 1
```

## AI (6 features, D = 12)

| Id            | D   | In one line                                                                                                       | Builds on                          | In place |
| ------------- | --- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------- | -------- |
| AI-NODE       | 3   | A workflow node calling a language model behind a provider abstraction, with a deterministic twin and cost limits | Node registry, key paths           | —        |
| AI-EVAL       | 2   | A labelled set (≥ 15) and one command measuring the AI node against the deterministic control, dated twice        | AI-NODE (required)                 | —        |
| AI-GUARD      | 2   | Third-party text never steers the model; personal data stripped before sending and restored after                 | Node registry, key paths           | —        |
| AI-MULTIMODAL | 2   | A node turning audio or images from an earlier node into text, with size limits and clean refusals                | Node registry, run states          | —        |
| AI-PROMPT     | 1   | Prompts versioned outside the code, chosen by configuration, two versions compared by one command                 | —                                  | —        |
| AI-REVIEW     | 2   | A node that suspends the run until a person approves, edits or rejects it on the web, with a timeout              | Executor, run states, both clients | —        |

## ENG (6 features, D = 13)

| Id            | D   | In one line                                                                                                  | Builds on                         | In place                                                                           |
| ------------- | --- | ------------------------------------------------------------------------------------------------------------ | --------------------------------- | ---------------------------------------------------------------------------------- |
| ENG-ADMIN     | 2   | An admin role and area to inspect and disable users and Services, without seeing tokens, with an audit trail | Auth, Services                    | —                                                                                  |
| ENG-ADR       | 1   | At least three significant ADRs, one about the workflow engine, with real alternatives and costs             | —                                 | 4 stack ADRs accepted; engine ADR 0005 proposed                                    |
| ENG-ASYNC     | 3   | Execution leaves the request, goes through an existing queue to a separate worker that loses no work         | Executor, hooks; a new dependency | —                                                                                  |
| ENG-EXT       | 2   | One node interface and startup registration, so a new node type never touches the engine                     | Node registry, `about.json`       | Service contract, startup registry and lint boundary in `server/src/engine` (#105) |
| ENG-RETRY     | 2   | Bounded retries with growing delays, no duplicate side effects, a dead-letter store the evaluator replays    | Run recording, failure semantics  | —                                                                                  |
| ENG-TEMPLATES | 3   | Export a workflow as a portable file without tokens; another user imports it with their own subscriptions    | Workflow format, subscriptions    | —                                                                                  |

## SEC (6 features, D = 13)

Each SEC feature also needs an evidence note ([`../security/`](../security/README.md)).

| Id         | D   | In one line                                                                                                               | Builds on                   | In place                                                                              |
| ---------- | --- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------- |
| SEC-AUTH   | 2   | Exact redirect allow list, replayed callbacks refused, code interception mitigated, rate-limited login, on web and mobile | Local and OIDC login        | —                                                                                     |
| SEC-CRYPTO | 2   | Third-party tokens encrypted at rest with an authenticated cipher, key outside the database, rotation documented          | OAuth2 token storage        | —                                                                                     |
| SEC-DEPS   | 1   | Dependency scanning on every contribution for server and both clients, with a blocking severity threshold                 | CI                          | Dependabot alerts and security updates, CodeQL; no blocking scan on pull requests yet |
| SEC-GDPR   | 2   | A personal data inventory, data export from the web, full account deletion that revokes tokens, enforced retention        | Auth, subscriptions, runs   | —                                                                                     |
| SEC-SSRF   | 2   | User-supplied outbound addresses checked against internal ranges, DNS rebinding and redirects, with timeouts              | A Service calling user URLs | —                                                                                     |
| SEC-THREAT | 3   | A threat model of execution and outbound calls, one attack chain played live, two detections implemented                  | Whole product               | —                                                                                     |

## SYS (6 features, D = 12)

| Id          | D   | In one line                                                                                                    | Builds on                | In place                                                                                |
| ----------- | --- | -------------------------------------------------------------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------- |
| SYS-BACKUP  | 2   | Scheduled, timestamped database backups outside the container, and one command that restores them              | Docker Compose, database | —                                                                                       |
| SYS-HEALTH  | 1   | A health endpoint reporting the database, auth providers and hook runner separately, within one second         | Server, hooks            | —                                                                                       |
| SYS-K8S     | 3   | Kubernetes manifests for the whole product, several server replicas surviving one deleted                      | Container images         | —                                                                                       |
| SYS-OBS     | 3   | Immutable run records, metrics a standard monitoring tool reads, a provisioned dashboard, run stats on the web | Run recording            | —                                                                                       |
| SYS-RELEASE | 2   | Images tagged by commit in a registry, tagged releases with the APK and changelog, automatic rollback          | CI, Docker Compose       | CI on every PR, release PRs to `main`, Epitech mirror; no images or tags                |
| SYS-SECRETS | 1   | Clean secret scan of content and history, a complete `.env.example`, secrets only through the environment      | Docker Compose           | gitleaks pre-commit and full-history CI scan, GitHub push protection; no `.env.example` |
