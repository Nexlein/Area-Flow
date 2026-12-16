# ADR 0005: Workflow engine: our own interpreter behind one Service contract

**Status:** Proposed · **Date:** 2026-12-07 · **Owner:** Saitamadupauvre · **Issues:** #105

## Why a record

What runs workflows decides how every Service, Action and REAction the four of us write plugs in, what the builder edits and what every stored workflow looks like. Changing it later means rewriting every Service, migrating stored workflows and the builder.

## Context

- Subject: a linear chain, at most one condition with two branches, branches never merge, at least four reactions possible, structure checked at save, declared published keys, key paths that substitute data and never evaluate it ([`SUBJECT.md`](../subject/SUBJECT.md#workflows)).
- Selected features ([`features-selection.md`](../plan/features-selection.md)): ENG-EXT (one interface covering validation and execution, startup registration, a new node touches only itself and its registration), ENG-RETRY (no duplicate side effect on retry), SEC-CRYPTO (stored tokens protected).
- Workflows are user data, built in the web client (W2) and saved through the API (W1), whose schemas are TypeBox (B2, [`errors.ts`](../../server/src/api/errors.ts)).
- Server: Fastify in TypeScript ([ADR 0001](0001-backend-fastify.md)); data in PostgreSQL ([ADR 0003](0003-persistence-postgresql.md)).

## Alternatives

One question: what runs a user's workflow?

| Option                                                      | For this project                                                                                                                                                                           | What the product would look like with it                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| A (proposed): our interpreter over a fixed tree             | A few files we can explain line by line; the stored shape is the subject's (one chain, one condition), so most invalid workflows cannot be written                                         | A workflow is one JSON document; one folder per Service declares its nodes                        |
| B: our interpreter over a generic graph (nodes and edges)   | Not chosen here: the subject allows a tree only, so we would write and test code rejecting cycles, merges and second conditions, and the builder would convert its tree to edges           | Any shape saved, then rejected at save when it leaves the bounds                                  |
| C: a workflow engine product (Temporal, a job-flow library) | Not chosen here: there each workflow is code a developer writes, while ours are user data edited in the builder; one more server to run, and the engine owner explains a product, not ours | User workflows translated into the product's model; retries and run history come from the product |

## Decision

Option A. Services plug into it through one contract ([`server/src/engine/contract/contract.ts`](../../server/src/engine/contract/contract.ts)), checked at startup, with the workflow shape and rules of [`workflow-model.md`](../architecture/workflow-model.md). Three rules come with it:

| Rule                                                                               | Why, for this project                                                                                            |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Services are listed by hand in `services/index.ts`, not discovered in their folder | The list is greppable: one look shows what ships, and a defense question "where is X registered?" has one answer |
| Nodes call their Service through `ctx.fetch`, never with a token                   | Credentials stay in one place (S1); a node cannot log a token or send it to a URL taken from a parameter         |
| The format is one TypeBox schema                                                   | The API validates and documents it with the same object the engine types, as B2's routes do                      |

How hooks detect events and schedule polls is the hooks ADR of B4 (#108).

## Consequences

| Cost or limit                                                                                                | How we survive it                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Retries, timeouts and run history are ours to write, not given by a product                                  | Their own tasks: executor B4, run recording H2, ENG-RETRY                                                                                               |
| A shape beyond the subject (nested conditions, merging branches) needs a new format version                  | `version` in every document; a change is a new ADR and a migration                                                                                      |
| Key paths are one level deep: `{{ node_2.file.name }}` does not exist                                        | The node publishes `file_name` as its own key                                                                                                           |
| Values have no null and no list: a list of recipients or labels cannot be published                          | A sometimes-absent value is an `optional` output; a list is published as text (`a, b, c`) when a use case needs it                                      |
| A literal `{{` cannot be written in a parameter                                                              | — (no use case needs it; an escape rule would complicate save and substitution)                                                                         |
| A node reaches only its Service's declared origins: a Service calling a URL the user types does not fit      | — (none planned; such a Service would also need SEC-SSRF, not selected)                                                                                 |
| Workflows are not queryable by node in SQL (e.g. "every workflow using Discord")                             | — (the MVP has no such screen; PostgreSQL can index inside `jsonb` if one comes)                                                                        |
| A node needing a Service SDK that wants the raw token cannot use it                                          | It calls the Service's HTTP API through `ctx.fetch`                                                                                                     |
| Events while a workflow is off are skipped, never caught up                                                  | —                                                                                                                                                       |
| A stored workflow can fall out of step with the registry (node type removed, new required parameter)         | Enabling re-checks it; a run that finds it outdated fails once and disables it ([`workflow-model.md`](../architecture/workflow-model.md#our-decisions)) |
| One mistake in a declaration stops the whole server at startup                                               | Accepted because a broken node would fail later in a user's run; the error names it, and a test loads the shipped Services                              |
| A node's types come from generics in `defineAction` and `defineReaction` that a Service author does not read | The guide shows the helpers only; [`contract.test.ts`](../../server/test/contract.test.ts) fails if a misread parameter or a missing output compiles    |

- **Fact:** node types register at startup with no dynamic loading of third-party code. ([`FEATURES.md`](../subject/FEATURES.md#eng-ext))
- **Fact:** a reference outside a node's declared keys is rejected when the workflow is saved. ([`SUBJECT.md`](../subject/SUBJECT.md#data-between-nodes))
- **Fact:** ESLint's `no-restricted-imports` rejects imports matching a pattern or a regular expression. ([ESLint rule docs](https://eslint.org/docs/latest/rules/no-restricted-imports))

## Evidence

- [`server/test/registry.test.ts`](../../server/test/registry.test.ts): declarations that stop startup (names, both languages, origins, choices and defaults), and the shipped Services load.
- [`server/test/contract.test.ts`](../../server/test/contract.test.ts): a misnamed parameter, a possibly missing one, a missing or mistyped output do not compile.
- [`server/test/format.test.ts`](../../server/test/format.test.ts): the schema accepts the documented shape and refuses shapes outside the bounds; key path parsing and its error codes.
- [`server/test/boundaries.test.ts`](../../server/test/boundaries.test.ts): ESLint refuses a Service importing another Service, the server, a database client or `process.env`, and any file but `server.ts` importing the Services; every Service is a flat folder.
- The guide's example ([`HOWTOCONTRIBUTE.md` § 6](../../HOWTOCONTRIBUTE.md#server-add-a-workflow-node-type)) was compiled, linted, registered and run against a fake `ctx.fetch` on 2026-12-08.
- ENG-EXT is proven later by history: each new Service is committed alone ([`task-breakdown.md`](../plan/task-breakdown.md)).

## History

- 2026-12-07: created.
- 2026-12-08: revised after Teddy's review (#126): origins for `ctx.fetch`, first poll, texts in two languages, choices and defaults, optional outputs, `validate`, malformed key paths rejected, registry built by the entry point; run scheduling moved to the hooks ADR; features aligned with the reworked plan (#124).
- 2026-12-08: revised after Nexlein's review (#126): one question in the alternatives, registration and credentials as rules with their reasons, format as a TypeBox schema, error codes as in #127, the hooks ADR assigned to B4.
- 2026-12-09: a Service lists its `actions` and `reactions` apart, the shape `about.json` serves, and declares each with `defineAction` or `defineReaction`, which type its parameters and outputs (#108).
- 2026-12-09: the engine is split into `contract/`, `workflow/`, `run/` and `hooks/`, each used through its `index.ts`; a Service imports `engine/contract/index.ts` (#108).
- 2026-12-16: `NodeContext` gains `webhook`, for a Service whose connection gives a webhook URL: Discord has no user token that posts a message.
