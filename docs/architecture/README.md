# Architecture

**Status:** stack accepted ([`../adr/`](../adr/README.md)); first version due at the MVP. Applies to every file of this folder.

## Components

Boundaries fixed by the subject; what runs in each box is decided in the ADRs.

```mermaid
flowchart LR
  subgraph compose [Docker Compose]
    S[Application server<br/>business logic, engine, hooks]
    DB[(Persistence)]
    W[Web client<br/>builder]
  end
  A[Android client<br/>monitoring] -->|HTTP, OpenAPI| S
  W -->|HTTP, OpenAPI| S
  S --> DB
  S <-->|Actions, REActions| X[Third-party Services]
  S -->|OIDC login| I[Identity provider]
```

## Server internals

How the server is split, so each slice knows where its code goes and four people add Services without touching the engine. Why: [ADR 0005](../adr/0005-workflow-engine-node-contract.md) (proposed). Workflow format and rules: [`workflow-model.md`](workflow-model.md).

| Rule                                    | In practice                                                                                                                               | Checked by                                        |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Only the entry point knows the Services | `server.ts` imports the list of Services, builds the registry and passes it to the routes and the engine; no other file imports a Service | ESLint `no-restricted-imports` in `npm run check` |
| A Service stays in its folder           | It imports its own files and `engine/contract.ts`, nothing else of the server: not another Service, the database or the config            | Same lint rule                                    |
| Pure core, effects at the edges         | Checks at save, `{{ }}` substitution and the condition are plain functions: no database, no HTTP                                          | Unit tests without a database                     |
| A node never sees a token               | It calls its Service through `ctx.fetch`, which reaches only the Service's declared origins and adds the owner's credentials there        | The contract has no token field                   |

```mermaid
flowchart TB
  E[server.ts<br/>entry point] --> IDX[services/index.ts<br/>the list of Services]
  IDX --> SV[services/&lt;id&gt;/<br/>one folder per Service]
  E -->|passes the Registry| D[domain folders<br/>routes: workflows, runs, about.json]
  E -->|passes the Registry| ENG[engine/<br/>save checks, executor, hook runner]
  D --> ENG
  SV --> C[engine/contract.ts]
  ENG --> C
```

| Folder or file           | Holds                                                                | Task, issue               |
| ------------------------ | -------------------------------------------------------------------- | ------------------------- |
| `engine/contract.ts`     | What a Service, an Action and a REAction declare and receive         | B3, #105                  |
| `engine/registry.ts`     | Checks the declarations at startup; the one catalogue everyone reads | B3, #105                  |
| `engine/format.ts`       | The workflow document and the key path parser                        | B3, #105                  |
| `engine/` (to come)      | Substitution and condition; executor; hook runner; save checks       | B4 #108, H1 #114, W1 #113 |
| `services/index.ts`      | The list of Services: one line each                                  | B3, #105                  |
| `services/<id>/`         | One Service: its declaration, Actions and REActions                  | H1 #114, S2 #116          |
| Domain folders (to come) | Routes, service and repository per domain; pattern set by B2         | B2, #107                  |

### Life of an event

How the hook runner and the executor of B4 and H1 are planned to use the contract; their ADR decides the details.

```mermaid
sequenceDiagram
  participant H as Hook runner
  participant T as Action (poll)
  participant DB as PostgreSQL
  participant X as Executor
  participant R as REAction (run)
  H->>T: poll(params, cursor)
  T-->>H: new events, next cursor
  H->>DB: one transaction: event id (unique), run "pending", cursor
  X->>DB: take a pending run and its copy of the workflow
  loop each step
    X->>R: run(ctx, substituted params)
    R-->>X: outputs
    X->>DB: step status and outputs
  end
  X->>DB: run finished, never changed again
```

| The server stops…     | Afterwards                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| during a poll         | Nothing was stored: the next poll returns the same events                                            |
| after the transaction | The run is pending in the database; the executor takes it after the restart                          |
| during a step         | The step is retried (ENG-RETRY) with the same idempotency key, so the Service can refuse a duplicate |

- The database's unique key on (workflow, event id) decides whether an event is new, so the same event never starts two runs, even with two server processes.
- The cursor and the seen events belong to the trigger as it is configured: enabling, re-enabling or editing the trigger (its type or parameters) resets both, and the first poll only marks "now" ([`workflow-model.md`](workflow-model.md#our-decisions)).

## API contract

The OpenAPI description is the contract between client and server members.

| Question                                                  | Answer                                                                                                                |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Written first (contract-first) or generated from the code | Generated from the route schemas, which also validate requests ([ADR 0001](../adr/0001-backend-fastify.md), proposed) |
| Served at, with its browsable interface                   |                                                                                                                       |
| Test that fails when code and description disagree        |                                                                                                                       |
| Error format shared by every endpoint                     |                                                                                                                       |

## Documents

| Document                                       | Covers                                                                 |
| ---------------------------------------------- | ---------------------------------------------------------------------- |
| [`workflow-model.md`](workflow-model.md)       | Nodes, validation at save, key paths, run lifecycle, failure semantics |
| [`persistence-model.md`](persistence-model.md) | Entities, relations, data structures, retention                        |
| [`auth.md`](auth.md)                           | Local accounts, OIDC login, identity linking, OAuth2, token lifecycle  |
| [`hooks.md`](hooks.md)                         | Action detection, event identity and deduplication, scheduling         |
| [`service-discovery.md`](service-discovery.md) | `about.json` schema and versioning                                     |
