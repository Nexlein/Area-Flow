# ADR 0005: Workflow engine: our interpreter behind one Service contract

**Status:** Proposed · **Date:** 2026-12-07 · **Owner:** Saitamadupauvre · **Issues:** #105

## Why a record

Every Service, Action and REAction the four of us write plugs into this contract; the builder's blocks and `about.json` are drawn from it; every stored workflow has its shape. Changing it later means rewriting every Service, migrating stored workflows and the builder.

## Context

- Subject: a linear chain, at most one condition with two branches, branches never merge, at least four reactions possible, structure checked at save, declared published keys, key paths that substitute data and never evaluate it ([`SUBJECT.md`](../subject/SUBJECT.md#workflows)).
- Selected features that shape the contract ([`features-selection.md`](../plan/features-selection.md)): ENG-EXT (one interface covering validation and execution, startup registration, a new node touches only itself and its registration), ENG-RETRY (no duplicate side effect on retry), SEC-CRYPTO (stored tokens protected).
- The clients exist in two languages (F2); the web builder is block-based: stacked blocks and one if/else block.
- Server: Fastify in TypeScript ([ADR 0001](0001-backend-fastify.md)); data in PostgreSQL ([ADR 0003](0003-persistence-postgresql.md)).

## Alternatives

| Option                                                        | For this project                                                                                                                                                               | What the product would look like with it                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| A (proposed): our interpreter over a fixed tree, one contract | A few files we can explain line by line; the format makes most invalid workflows impossible; maps one-to-one onto the builder's blocks                                         | One folder per Service declaring its nodes, one line in a list; a workflow is one JSON document |
| B: generic graph, nodes and edges                             | Not chosen here: the subject allows a tree only, so we would write and test code rejecting cycles, merges and second conditions, and the builder would convert blocks to edges | Any shape saved, then rejected at save when it leaves the bounds                                |
| C: a workflow engine product (Temporal, a job-flow library)   | Not chosen here: there each workflow is code a developer writes, while ours are user data edited in the builder; one more server to run and explain                            | User workflows translated into the product's model; retries and history from the product        |
| D: Service folders discovered and loaded at startup           | Not chosen here: registration becomes invisible in the code, and ENG-EXT asks for registration with no dynamic loading                                                         | Dropping a folder adds a Service                                                                |
| E: nodes read tokens and call their Service themselves        | Not chosen here: every node would handle tokens and refresh, and one careless log or wrong URL leaks a token                                                                   | Each Service file manages its own credentials                                                   |

## Decision

The engine is our own interpreter; Services plug into it through one contract, checked at startup:

- **Contract** ([`server/src/engine/contract.ts`](../../server/src/engine/contract.ts)): a Service declares `id`, its texts in both languages, `auth`, the `origins` it calls, and its nodes. A node declares `name` (its id is `<service>.<name>`), typed `params` (with optional `choices` and `default`) and `outputs` (some `optional`), an optional `validate`, then `poll(ctx, params, cursor)` (an Action; the first poll returns no event, only a cursor) or `run(ctx, params)` (a REAction). `ctx` offers `fetch` limited to the Service's origins with the owner's credentials added, a timeout `signal`, `log`, and for a REAction an `idempotencyKey`.
- **Registry**: a static list in [`server/src/services/index.ts`](../../server/src/services/index.ts), imported by the entry point only and passed on as a `Registry`; ESLint keeps every other file from importing a Service, and a Service from importing anything but its own files and the contract.
- **Workflow**: the tree of [`workflow-model.md`](../architecture/workflow-model.md#workflow-format), version 1, stored as one JSON document without credentials; each run keeps a copy; the condition is built into the engine; a malformed key path is rejected at save; a value missing at run time fails the node and stops the run.

How hooks schedule polls and how runs are queued and executed is the hooks ADR of B4 and H1.

## Consequences

| Cost or limit                                                                                             | How we survive it                                                                                                                     |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Retries, timeouts and run history are ours to write, not given by a product                               | Their own tasks: executor B4, run recording H2, ENG-RETRY                                                                             |
| A shape beyond the subject (nested conditions, merging branches) needs a new format version               | `version` in every document; a change is a new ADR and a migration                                                                    |
| Key paths are one level deep: `{{ node_2.file.name }}` does not exist                                     | The node publishes `file_name` as its own key                                                                                         |
| Values have no null and no list: a list of recipients or labels cannot be published                       | A sometimes-absent value is an `optional` output; a list is published as text (`a, b, c`) when a use case needs it                    |
| A literal `{{` cannot be written in a parameter                                                           | — (no use case needs it; an escape rule would complicate save and substitution)                                                       |
| A node can reach only its Service's declared origins: a Service calling a URL the user types does not fit | — (none planned; such a Service would also need SEC-SSRF, not selected)                                                               |
| Workflows are not queryable by node in SQL (e.g. "every workflow using Discord")                          | — (the MVP has no such screen; PostgreSQL can still index inside `jsonb` if one comes)                                                |
| A node needing a Service SDK that wants the raw token cannot use it                                       | It calls the Service's HTTP API through `ctx.fetch`                                                                                   |
| Events while a workflow is off are skipped, never caught up                                               | Accepted because a burst of old events would surprise the user more; the run history shows when it was off                            |
| One mistake in a declaration stops the whole server at startup                                            | Accepted because a broken node would fail later in a user's run; the error names it, and a test loads the shipped Services            |
| The workflow shape exists as TypeScript types only, which neither incoming JSON nor the client can use    | Proposed in B2 (#107): one JSON Schema in TypeBox, from which the types and the OpenAPI derive; a new dependency, so the team decides |

- **Fact:** node types register at startup with no dynamic loading of third-party code. ([`FEATURES.md`](../subject/FEATURES.md#eng-ext))
- **Fact:** a reference outside a node's declared keys is rejected when the workflow is saved. ([`SUBJECT.md`](../subject/SUBJECT.md#data-between-nodes))
- **Fact:** ESLint's `no-restricted-imports` rejects imports matching a pattern or a regular expression, type-only imports included unless allowed. ([ESLint rule docs](https://eslint.org/docs/latest/rules/no-restricted-imports))

## Evidence

- [`server/test/registry.test.ts`](../../server/test/registry.test.ts), [`server/test/format.test.ts`](../../server/test/format.test.ts): registration rules (names, both languages, origins, choices and defaults), the shipped Services load, key path parsing and malformed key paths.
- Boundary rule, checked by hand on 2026-12-08: an engine file importing `services/index.ts`, and a Service file importing `engine/registry.ts`, `config.ts`, another Service or `services/index.ts`, each fail `npm run lint -w server`; its own files and `engine/contract.ts` pass.
- ENG-EXT is proven later by history: each new Service is committed alone ([`task-breakdown.md`](../plan/task-breakdown.md)).

## History

- 2026-12-07: created.
- 2026-12-08: revised after review (#126): origins for `ctx.fetch`, first poll, texts in two languages, choices and defaults, optional outputs, `validate`, malformed key paths rejected, registry passed by the entry point; run scheduling moved to the hooks ADR; features aligned with the reworked plan (#124).
