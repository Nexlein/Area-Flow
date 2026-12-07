# Additional features selection

**Status:** Draft, 14 features proposed on 2026-12-07, all planned in the MVP ([roadmap](task-breakdown.md#mvp-roadmap)); owners and learning rationale to be filled by the team. Chosen at Plan, revisable once at MVP, then frozen. Catalogue: [`../subject/FEATURES.md`](../subject/FEATURES.md) · one-line overview: [`features-overview.md`](features-overview.md) · rules: [subject](../subject/SUBJECT.md#additional-features) · tracking: [`../features/README.md`](../features/README.md).

Our rules: **D ≥ 8** (M = 4) with some margin, in case one is not finished · features spread fairly between members · features that shape the architecture are built in from the start rather than retrofitted.

## Selection

| Id            | Difficulty | Owner | Weakness it targets (learning rationale) | Real need in our product                                                                                      | Depends on                                                   |
| ------------- | ---------- | ----- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| ENG-ADR       | 1          |       |                                          | Every member defends the decisions orally; the stack choices are already recorded as ADRs                     | ADRs on the workflow engine, the hooks and the job queue     |
| ENG-EXT       | 2          |       |                                          | Four people add Services, Actions and REActions in parallel without touching the engine                       | The node type interface (task E1)                            |
| ENG-RETRY     | 2          |       |                                          | Third-party APIs fail transiently, and a retried REAction must not post or create twice                       | Run recording and failure semantics                          |
| ENG-ASYNC     | 3          |       |                                          | Hooks and third-party calls are slow; a run must neither block the API nor be lost on restart                 | The job queue ADR (to decide on day 1), a new dependency     |
| ENG-ADMIN     | 2          |       |                                          | Support disables a user or a broken Service without opening the database or seeing tokens                     | Auth; links to the SYS-OBS run records                       |
| ENG-TEMPLATES | 3          |       |                                          | Users share a workflow without sharing their accounts                                                         | The workflow format, subscriptions                           |
| SYS-SECRETS   | 1          |       |                                          | OAuth client secrets and the token key must never reach the repository, an image or a log                     | Docker Compose                                               |
| SYS-HEALTH    | 1          |       |                                          | With a database, a worker and several providers, say which one is down                                        | The ENG-ASYNC worker                                         |
| SYS-BACKUP    | 2          |       |                                          | Workflows and subscriptions are the user's work; prove we can restore them                                    | Docker Compose; SEC-CRYPTO protects the tokens in backups    |
| SYS-RELEASE   | 2          |       |                                          | Know which version runs and put yesterday's back in minutes                                                   | An image registry and a deploy target (to decide)            |
| SYS-OBS       | 3          |       |                                          | Understand a run after it happened, and see which workflow fails most                                         | Run recording; new dependencies (Prometheus client, Grafana) |
| SEC-DEPS      | 1          |       |                                          | A TypeScript stack pulls many npm packages into the server and both clients                                   | CI; Dependabot alerts and CodeQL already on                  |
| SEC-CRYPTO    | 2          |       |                                          | We store third-party tokens that act for users unattended                                                     | OAuth2 token storage                                         |
| SEC-AUTH      | 2          |       |                                          | We build local and OIDC login on web and mobile: the callback and the login form are the first attack surface | Local and OIDC login; a rate-limiting dependency             |

**Total D:** 27 / 8 (ENG 13, SYS 9, SEC 5)

How the selected features build on the common base and on each other. Solid arrow: builds on. Dashed arrow: relies on another selected feature.

```mermaid
flowchart LR
  subgraph Base[Common base]
    IFACE[Node interface]
    FMT[Workflow format]
    EXEC[Executor]
    RUNS[Run recording]
    LOGIN[Local and OIDC login]
    TOKENS[OAuth2 token storage]
    SUBS[Subscriptions]
    CI[CI]
    COMPOSE[Docker Compose]
  end
  EXT[ENG-EXT] --> IFACE
  ADR[ENG-ADR] --> FMT
  ASYNC[ENG-ASYNC] --> EXEC
  RETRY[ENG-RETRY] --> RUNS
  TPL[ENG-TEMPLATES] --> FMT & SUBS
  ADMIN[ENG-ADMIN] --> LOGIN
  ADMIN -. links to run records .-> OBS
  OBS[SYS-OBS] --> RUNS
  HEALTH[SYS-HEALTH] -. checks the worker .-> ASYNC
  BACKUP[SYS-BACKUP] --> COMPOSE
  BACKUP -. tokens protected by .-> CRYPTO
  RELEASE[SYS-RELEASE] --> CI & COMPOSE
  SECRETS[SYS-SECRETS] --> COMPOSE
  DEPS[SEC-DEPS] --> CI
  CRYPTO[SEC-CRYPTO] --> TOKENS
  AUTH[SEC-AUTH] --> LOGIN
  classDef eng stroke:#0075ca,stroke-width:2px
  classDef sys stroke:#1a7f37,stroke-width:2px
  classDef sec stroke:#d73a4a,stroke-width:2px
  class EXT,ADR,ASYNC,RETRY,TPL,ADMIN eng
  class OBS,HEALTH,BACKUP,RELEASE,SECRETS sys
  class DEPS,CRYPTO,AUTH sec
```

Border color: blue ENG, green SYS, red SEC.

## Considered, not selected

| Id            | Why not                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ |
| AI-NODE       | ENG and SYS first; needs a model provider account and a cost budget                                                      |
| AI-EVAL       | Requires AI-NODE                                                                                                         |
| AI-GUARD      | ENG and SYS first; its value comes with a model in the loop                                                              |
| AI-MULTIMODAL | ENG and SYS first; no Service of ours produces audio or images yet                                                       |
| AI-PROMPT     | ENG and SYS first; no prompt exists without an AI node                                                                   |
| AI-REVIEW     | ENG and SYS first; suspending runs is a large engine change on top of ENG-ASYNC and ENG-RETRY                            |
| SYS-K8S       | Docker Compose covers the subject; a cluster adds infrastructure the MVP does not need                                   |
| SEC-GDPR      | Export and deletion only make sense once the data model is stable; candidate for the Final                               |
| SEC-SSRF      | Needed only if a Service calls an address the user types (RSS, HTTP request); selected at once if we pick such a Service |
| SEC-THREAT    | Difficulty 3 and models the finished product; candidate for the Final                                                    |

## Harder than estimated

Tell the local manager while the selection can still change.

| Date | Feature | What made it harder | Manager told on |
| ---- | ------- | ------------------- | --------------- |

## Revision at MVP

The last allowed change: date, change, evidence, cost.
