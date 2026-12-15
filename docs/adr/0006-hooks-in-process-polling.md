# ADR 0006: Hooks: in-process polling, recorded before it runs

**Status:** Proposed · **Date:** 2026-12-09 · **Owner:** Saitamadupauvre · **Issues:** #108

## Why a record

How hooks notice an Action decides what every Action must implement, how late a workflow starts, what survives a restart and whether an event can run twice. Changing it later means rewriting every Action and the tables that remember events.

## Context

- Subject: hooks start the matching workflow with no client open, never treat the same occurrence as new twice; how events are identified, scheduled and persisted is ours to defend ([`SUBJECT.md`](../subject/SUBJECT.md#hooks)).
- The node contract gives every Action one method, `poll(ctx, params, cursor)`, and a first poll that returns no event ([ADR 0005](0005-workflow-engine-node-contract.md), [`workflow-model.md`](../architecture/workflow-model.md#our-decisions)).
- ENG-ASYNC (a separate worker and a queue) was dropped at the MVP rework; ENG-RETRY comes at the Final ([`features-selection.md`](../plan/features-selection.md)).
- The database has `TriggerState` (the cursor) and `SeenOccurrence` (unique per workflow and event key) since B1 ([`persistence-model.md`](../architecture/persistence-model.md)).

## Alternatives

| Option                                                       | For this project                                                                                                                                                               | What the product would look like with it                                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| A (proposed): poll in the server's process, record, then run | One method per Action, testable with a fake Service; a recorded event survives a crash; no other process to run in Compose                                                     | A workflow starts up to a minute after its event; each enabled workflow costs a call a minute  |
| B: webhooks from each Service                                | Not chosen here: the server needs a public HTTPS address the Services can reach, which a local Compose demo has not, and each Service registers and verifies hooks its own way | Instant starts where a Service offers webhooks, polling anyway for those that do not           |
| C: a queue and a separate worker (ENG-ASYNC)                 | Not chosen here: a broker or job library to add and run, for a load four users never reach; the feature was dropped                                                            | Polls and runs scale across processes; one more container and dependency to explain            |
| D: run each event inside the poll that found it              | Not chosen here: a crash between "event seen" and "run done" loses the event, since the seen key stops it being found again                                                    | The same flow without the waiting run, and a hole the subject's "never twice" does not forgive |

## Decision

Option A. Every 60 s (`POLL_EVERY_MS`), the hook loop polls each enabled workflow's Action with its cursor, each with a 30 s deadline. In one transaction it records each event whose key is new for the workflow as a waiting run with a copy of the workflow, then saves the cursor. The run loop takes waiting runs one at a time, oldest first, apart from the polls: a poll starts every 60 s however long the runs take, with at most one poll round and one run loop at a time. A run whose store write fails is marked failed (`interrupted`), or logged as left running until the next start when the store refuses that too, and the loop goes on with the next one. After a stop, no run is taken; the one already taken finishes. At startup, runs a stop cut mid-step are marked failed (`interrupted`), never run again.

## Consequences

| Cost or limit                                                                      | How we survive it                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A workflow starts up to 60 s after its event                                       | — (no use case of the MVP needs it faster)                                                                                                                                                                                                                                                       |
| Every enabled workflow calls its Service once a minute, even when nothing happened | One interval for all; an Action whose Service limits calls gets its own interval when a Service needs it                                                                                                                                                                                         |
| One run at a time: a slow workflow delays the others                               | Each step stops at 30 s, so a run waits at most its steps' deadlines; polls go on every 60 s meanwhile, so a queue delays runs, never the detection of events                                                                                                                                    |
| A run cut by a restart fails instead of finishing                                  | The user sees `interrupted` in the run history; retries and replays, with idempotency keys, come with ENG-RETRY                                                                                                                                                                                  |
| A poll runs up to 30 s, during which the user may disable or edit the workflow     | The poll saves nothing when the workflow's row version changed. An edit that leaves the trigger alone keeps the cursor, so the next poll finds the events again; enabling again or editing the trigger resets it, so the next poll is a first poll ([hooks](../architecture/hooks.md#decisions)) |
| One server process: a second one would poll the same workflows twice               | The unique key still refuses a second run of the same event; scaling out is not an MVP need                                                                                                                                                                                                      |

- **Fact:** hooks must avoid treating the same occurrence as a new event indefinitely, and how events are identified, scheduled and persisted is the group's decision. ([`SUBJECT.md`](../subject/SUBJECT.md#hooks))
- **Fact:** ENG-ASYNC was dropped at the MVP rework: a separate worker and a queue dependency. ([`features-selection.md`](../plan/features-selection.md#considered-not-selected))
- **Fact:** `preClose` hooks run before the server stops listening and before `onClose` hooks, where the database disconnects. ([Fastify docs, Server.close](https://fastify.dev/docs/latest/Reference/Server/#close))

## Evidence

- [`server/test/hooks.test.ts`](../../server/test/hooks.test.ts): the first poll starts no run; each event runs once, a repeated key never; a failing trigger does not stop another workflow, and its next poll finds the event again; a workflow out of step is disabled; a run cut by a stop fails as `interrupted`; once started, the engine polls each period with no request, and still does while slow runs are queued; a store write that throws fails that run only, even when the store refuses to record the failure; a stop during a poll takes no run.
- [`server/test/engine-store.test.ts`](../../server/test/engine-store.test.ts), on the memory store and on PostgreSQL: an occurrence polled twice, or twice in one poll, runs once; after a restart, a recorded occurrence does not run again and a waiting run runs once; a run cut by a stop fails as `interrupted`; a disabled workflow is not polled; enabling again or editing the trigger makes a first poll; a poll overtaken by a disable or an edit saves nothing; old occurrences are forgotten.
- [`server/test/executor.test.ts`](../../server/test/executor.test.ts): a trigger, four reactions and a condition run end to end with test-only nodes; the first failure stops the run.

## History

- 2026-12-09: created.
- 2026-12-14: the state is stored in PostgreSQL (#114); a poll overtaken by a disable or an edit saves nothing; consequence and evidence updated.
- 2026-12-15: polls start every period apart from the run loop (a long queue no longer delays them); a failed store write fails its run only; no run is taken after a stop (#134).
