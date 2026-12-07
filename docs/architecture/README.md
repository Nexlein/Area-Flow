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

| Rule                                      | In practice                                                                                                   | Checked by                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Dependencies point to the contract        | Routes and engine import the contract; a Service imports only `engine/contract.ts`; nothing imports a Service | ESLint `no-restricted-imports` in `npm run check` |
| Pure core, effects at the edges           | Checks at save, `{{ }}` substitution and the condition are plain functions: no database, no HTTP              | Unit tests without a database                     |
| A run is a database row before it is work | A hook stores the event and a pending run in one transaction; the executor takes pending runs                 | Restart and duplicate tests (#114)                |
| A node never sees a token                 | It calls its Service through `ctx.fetch`, which adds the owner's credentials                                  | The contract has no token field                   |

```mermaid
flowchart TB
  API[api/<br/>routes: auth, workflows, runs, about.json] --> ENG[engine/<br/>save checks, executor, hooks runner]
  API --> C[engine/contract.ts + registry]
  ENG --> C
  SV[services/&lt;id&gt;/<br/>one folder per Service] --> C
  IDX[services/index.ts<br/>the list of Services] --> SV
```

| Folder or file       | Holds                                                                | Issue            |
| -------------------- | -------------------------------------------------------------------- | ---------------- |
| `engine/contract.ts` | What a Service, an Action and a REAction declare and receive         | #105             |
| `engine/registry.ts` | Checks the declarations at startup; the one catalogue everyone reads | #105             |
| `engine/format.ts`   | The workflow document and the key path syntax                        | #105             |
| `engine/` (to come)  | Save checks; substitution and condition; executor; hooks runner      | #113, #108, #114 |
| `services/index.ts`  | The list of Services: one line each                                  | #105             |
| `services/<id>/`     | One Service: its declaration, Actions and REActions                  | #114, #116       |
| `api/` (to come)     | Routes, one folder per slice; pattern set by #107                    | #107             |

### Life of an event

```mermaid
sequenceDiagram
  participant H as Hooks runner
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

The database's unique key on (workflow, event id) decides whether an event is new, so the same event never starts two runs, even with two server processes. At the MVP the executor runs inside the server process; ENG-ASYNC moves the same code to a separate worker container. Which queue carries the pending runs is the job queue ADR (task F3).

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
