# Architecture

**Status:** stack accepted ([`../adr/`](../adr/README.md)); first version, for the MVP. Applies to every file of this folder.

## Components

Boundaries fixed by the subject; what runs in each box is decided in the ADRs. The diagram is the target: the Android client's screens, OIDC login and the web client's Compose service are not built yet ([final product](../plan/final-product.md)).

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

| Rule                                            | In practice                                                                                                                                                                                                                                         | Checked by                                                                 |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Only the entry point knows the Services         | `server.ts` imports the list of Services and builds the registry before listening; the routes and the engine receive it as a parameter; no other file imports a Service                                                                             | ESLint `no-restricted-imports`, tested by `server/test/boundaries.test.ts` |
| A Service stays in its folder                   | A flat folder; it imports its own files, `engine/contract/index.ts` and packages, but not another Service, the server's files, a database client (`pg`, `@prisma/*`) or `process.env`                                                               | Same lint rules and test                                                   |
| An engine folder is used through its `index.ts` | `engine/` has four layers, each using only those before it: `contract/`, `workflow/`, `run/`, `hooks/`. From outside a folder, import its `index.ts` (`../run/index.ts`), never another of its files; Node needs the file name, not the bare folder | Same lint rules and test                                                   |
| Pure core, effects at the edges                 | Checks at save, `{{ }}` substitution and the condition are plain functions: no database, no HTTP                                                                                                                                                    | Unit tests without a database                                              |
| A node never sees a token                       | It calls its Service through `ctx.fetch`, which reaches only the Service's declared origins and adds the owner's credentials there                                                                                                                  | The contract has no token field                                            |

```mermaid
flowchart TB
  E[server.ts<br/>entry point] --> IDX[services/index.ts<br/>the list of Services]
  IDX --> SV[services/&lt;id&gt;/<br/>one folder per Service]
  E -->|passes the Registry| D[api/<br/>routes: workflows, runs, about.json]
  E -->|passes the Registry| ENG[engine/<br/>save checks, executor, hook runner]
  D --> ENG
  SV --> C[engine/contract/]
  ENG --> C
```

| Folder or file         | Holds                                                                                                                                                                  | Task, issue               |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `engine/contract/`     | What a Service, an Action and a REAction declare and receive; the registry that checks them at startup                                                                 | B3, #105                  |
| `engine/workflow/`     | The workflow document as a TypeBox schema, the key path parser, substitution, the condition and the save check                                                         | B3 #105, B4 #108, W1 #113 |
| `engine/run/`          | Runs one run: resolves its nodes, substitutes, calls each REAction through `ctx.fetch` with a deadline; what a run records                                             | B4, #108                  |
| `engine/hooks/`        | The hook loop and the run loop ([ADR 0006](../adr/0006-hooks-in-process-polling.md)), and the interface of the store they share; a memory store for the engine's tests | B4 #108; H1 #114          |
| `runs/store.ts`        | The engine's store in PostgreSQL: cursors, seen occurrences, runs and their steps                                                                                      | H1 #114, H2 #119          |
| `runs/history.ts`      | The run history read from PostgreSQL: a workflow's runs, one run with its steps                                                                                        | H2, #119                  |
| `services/index.ts`    | The list of Services: an import and an entry each                                                                                                                      | B3, #105                  |
| `services/<id>/`       | One Service: its declaration, Actions and REActions                                                                                                                    | H1 #114, S2 #116          |
| `api/`                 | Routes, one file per domain; pattern: [add an endpoint](../../HOWTOCONTRIBUTE.md#server-add-an-endpoint)                                                               | B2, #107                  |
| `api/accounts.ts`      | Register, confirm, log in and log out ([local accounts](auth.md#local-accounts))                                                                                       | A1, #110                  |
| `api/subscriptions.ts` | Connect, list and disconnect Service accounts ([Service accounts](auth.md#service-accounts))                                                                           | S1, #112                  |
| `api/runs.ts`          | `GET /workflows/{id}/runs` and `GET /runs/{id}` ([run lifecycle](workflow-model.md#run-lifecycle))                                                                     | H2, #119                  |
| `api/about.ts`         | `GET /about.json`, built from the registry ([service discovery](service-discovery.md))                                                                                 | B4, #108                  |
| `api/workflows.ts`     | `/workflows`: create, read, list, edit, delete, enable, disable; refuses at save with [`checkWorkflow`](../../server/src/engine/workflow/check.ts)                     | W1, #113                  |
| `workflows/store.ts`   | The workflows of each user in PostgreSQL; resets a trigger's state when its trigger is edited or the workflow enabled again                                            | W1, #113                  |

### Life of an event

How the hook loop and the run loop use the contract ([`hooks.ts`](../../server/src/engine/hooks/hooks.ts)); why: [ADR 0006](../adr/0006-hooks-in-process-polling.md).

```mermaid
sequenceDiagram
  participant H as Hook runner
  participant T as Action (poll)
  participant DB as PostgreSQL
  participant X as Executor
  participant R as REAction (run)
  H->>T: poll(params, cursor), every 60 s
  T-->>H: new events, next cursor
  H->>DB: one transaction: event key (unique), run "waiting" with a copy of the workflow and a "trigger" step holding the event's outputs, cursor
  H->>X: wake up
  X->>DB: take the oldest waiting run, mark it "running"
  loop each step, then one branch of the condition
    X->>R: run(ctx, substituted params)
    R-->>X: outputs
    X->>DB: step status and outputs
  end
  X->>DB: run finished, never changed again
```

| The server stops…     | Afterwards                                                                                                                                                                   |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| during a poll         | Nothing was stored: the next poll returns the same events                                                                                                                    |
| after the transaction | The run is waiting in the database; the run loop takes it after the restart                                                                                                  |
| during a step         | At startup the run fails as `interrupted`, never run twice. With ENG-RETRY (Final), the step is retried with the same idempotency key, so the Service can refuse a duplicate |

The database's unique key on (workflow, event id) decides whether an event is new, so the same event never starts two runs, even with two server processes. First poll, reset on edit, missing values: [`workflow-model.md`](workflow-model.md#our-decisions).

## API contract

The OpenAPI description is the contract between client and server members.

| Question                                                  | Answer                                                                                                                                                                                                                                                             |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Written first (contract-first) or generated from the code | Generated from the route schemas, which also validate requests ([ADR 0001](../adr/0001-backend-fastify.md))                                                                                                                                                        |
| Served at, with its browsable interface                   | `/docs` (UI) and `/docs/json`, public; committed as [`server/openapi.json`](../../server/openapi.json) for client generation                                                                                                                                       |
| Test that fails when code and description disagree        | `server/test/openapi.test.ts`: the committed file equals the generated one; every operation documents a success, 500, and 401 when protected. Responses are serialized by the same schemas, and an `HttpError` whose status the route does not declare answers 500 |
| Error format shared by every endpoint                     | `ApiError` `{ code, message, fields? }` ([`errors.ts`](../../server/src/api/errors.ts)): clients translate `code`; `fields` maps a field path to the rule it broke                                                                                                 |

## Documents

| Document                                       | Covers                                                                 |
| ---------------------------------------------- | ---------------------------------------------------------------------- |
| [`workflow-model.md`](workflow-model.md)       | Nodes, validation at save, key paths, run lifecycle, failure semantics |
| [`persistence-model.md`](persistence-model.md) | Entities, relations, data structures, retention                        |
| [`auth.md`](auth.md)                           | Local accounts, OIDC login, identity linking, OAuth2, token lifecycle  |
| [`hooks.md`](hooks.md)                         | Action detection, event identity and deduplication, scheduling         |
| [`service-discovery.md`](service-discovery.md) | `about.json` schema and versioning                                     |
