# ADR 0005: Workflow engine: our interpreter behind one Service contract

**Status:** Proposed · **Date:** 2026-12-07 · **Owner:** Saitamadupauvre · **Issues:** #105

## Why a record

Every Service, Action and REAction the four of us write plugs into this contract; the builder's blocks and `about.json` are drawn from it; every stored workflow has its shape. Changing it later means rewriting every Service, migrating stored workflows and the builder.

## Context

- Subject: a linear chain, at most one condition with two branches, branches never merge, at least four reactions possible, structure checked at save, declared published keys, key paths that substitute data and never evaluate it; hooks run with no client open and never treat the same occurrence as new twice ([`SUBJECT.md`](../subject/SUBJECT.md#workflows)).
- Selected features that shape the engine ([`features-selection.md`](../plan/features-selection.md)): ENG-EXT (one interface, startup registration, a new node touches only itself and its registration), ENG-ASYNC (a separate worker loses no work), ENG-RETRY (no duplicate side effect on retry), ENG-TEMPLATES (share a workflow without sharing credentials), SEC-CRYPTO (stored tokens protected).
- The web builder is block-based: stacked blocks and one if/else block.
- Server: Fastify in TypeScript ([ADR 0001](0001-backend-fastify.md)); data in PostgreSQL ([ADR 0003](0003-persistence-postgresql.md)).

## Alternatives

| Option                                                        | For this project                                                                                                                                                               | What the product would look like with it                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| A (proposed): our interpreter over a fixed tree, one contract | About ten files we can explain line by line; the format makes most invalid workflows impossible; maps one-to-one onto the builder's blocks                                     | One folder per Service declaring its nodes, one line in a list; a workflow is one JSON document |
| B: generic graph, nodes and edges                             | Not chosen here: the subject allows a tree only, so we would write and test code rejecting cycles, merges and second conditions, and the builder would convert blocks to edges | Any shape saved, then rejected at save when it leaves the bounds                                |
| C: a workflow engine product (Temporal, a job-flow library)   | Not chosen here: there each workflow is code a developer writes, while ours are user data edited in the builder; one more server to run and explain                            | User workflows translated into the product's model; retries and history from the product        |
| D: Service folders discovered and loaded at startup           | Not chosen here: registration becomes invisible in the code, and ENG-EXT asks for registration with no dynamic loading                                                         | Dropping a folder adds a Service                                                                |
| E: nodes read tokens and call their Service themselves        | Not chosen here: every node would handle tokens and refresh, and one careless log leaks a token                                                                                | Each Service file manages its own credentials                                                   |

## Decision

1. **Contract** ([`server/src/engine/contract.ts`](../../server/src/engine/contract.ts)): a Service declares `id`, `name`, `auth` and its nodes; a node declares `name` (its id is `<service>.<name>`), typed `params` and `outputs`, then `poll(ctx, params, cursor)` returning events with a unique id (an Action) or `run(ctx, params)` returning its outputs (a REAction). `ctx` offers `fetch` with the owner's credentials added, a timeout `signal`, `log`, and for a REAction an `idempotencyKey` (`<run id>:<node id>`).
2. **Registry**: a static list in [`server/src/services/index.ts`](../../server/src/services/index.ts), checked once at startup; `about.json`, the save checks and the executor read it. ESLint forbids the engine to import a Service, and a Service to import anything but the contract.
3. **Workflow**: the tree of [`workflow-model.md`](../architecture/workflow-model.md#workflow-format), version 1, stored as one JSON document without credentials; each run keeps a copy; the condition is built into the engine; a value missing at run time fails the node and stops the run.
4. **Runs**: a hook stores the event (unique per workflow) and a pending run in one transaction; the executor takes pending runs. It runs in the server process at the MVP and in a worker with ENG-ASYNC; the queue is the job queue ADR (task F3).

## Consequences

| Cost or limit                                                                               | How we survive it                                                                                                         |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Retries, timeouts and run history are ours to write, not given by a product                 | Their own tasks: executor #108, run recording #119, ENG-RETRY                                                             |
| A shape beyond the subject (nested conditions, merging branches) needs a new format version | `version` in every document; a change is a new ADR and a migration                                                        |
| Key paths are one level deep: `{{ node_2.file.name }}` does not exist                       | The node publishes `file_name` as its own key                                                                             |
| Workflows are not queryable by node in SQL (e.g. "every workflow using Discord")            | — (the MVP has no such screen; PostgreSQL can still index inside `jsonb` if one comes)                                    |
| A node needing a Service SDK that wants the raw token cannot use it                         | It calls the Service's HTTP API through `ctx.fetch`                                                                       |
| Triggers are polled; a Service offering webhooks still goes through `poll`                  | Hooks decide detection per Action (#114); a webhook can store events that `poll` then returns                             |
| One mistake in a declaration stops the whole server at startup                              | Accepted because a broken node would fail later in a user's run; the error names it, and CI starts the registry in a test |
| A side effect may happen twice when the server stops between the call and its record        | The REAction passes `idempotencyKey` to Services that support one; ENG-RETRY documents the others                         |

- **Fact:** node types register at startup with no dynamic loading of third-party code. ([`FEATURES.md`](../subject/FEATURES.md#eng-ext))
- **Fact:** a reference outside a node's declared keys is rejected when the workflow is saved. ([`SUBJECT.md`](../subject/SUBJECT.md#data-between-nodes))
- **Fact:** ESLint's `no-restricted-imports` rejects imports matching gitignore-style patterns, type-only imports included unless allowed. ([ESLint rule docs](https://eslint.org/docs/latest/rules/no-restricted-imports))

## Evidence

- [`server/test/registry.test.ts`](../../server/test/registry.test.ts), [`server/test/format.test.ts`](../../server/test/format.test.ts): registration rules, the shipped Services start, key path syntax.
- Boundary rule: a file in `engine/` importing `services/index.ts`, and a Service importing `engine/registry.ts`, each fail `npm run lint -w server` (checked by hand on 2026-12-07).
- ENG-EXT is proven later by history: each new Service is committed alone ([`task-breakdown.md`](../plan/task-breakdown.md)).

## History

- 2026-12-07: created.
