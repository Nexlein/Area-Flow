# Architecture Decision Records

One short file per significant choice: why it deserved a record, context, alternatives, decision, consequences, later revisions. Built to answer a defense question in under a minute.

| Situation         | Do                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| New decision      | Copy [`0000-template.md`](0000-template.md), take the next number, add a row to the index                 |
| Decision refined  | Edit its ADR, add a History line                                                                          |
| Decision reversed | New ADR; the old one becomes `Superseded by ADR NNNN`; log it in [`../plan/README.md`](../plan/README.md) |

- Lines marked **Fact:** link their source; the rest is our reasoning.
- Alternatives are rejected **for this project**, never declared bad in general.
- Records so far: the stack (0001 to 0004, [`../plan/`](../plan/README.md)), the workflow engine (0005), the hooks (0006). Next: the open questions of [`../architecture/`](../architecture/README.md).

## Index

| ADR                                           | Topic                 | Status   | Decision                                                                                        | Questions it answers                                                                       |
| --------------------------------------------- | --------------------- | -------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [0001](0001-backend-fastify.md)               | Back-end framework    | Accepted | Fastify 5.12.x, TypeScript                                                                      | Why this server framework, and what do we accept with it?                                  |
| [0002](0002-frontend-solid-capacitor.md)      | Front-end             | Accepted | Solid 1.9.x and Capacitor 8.x (6.2.x fallback); Capacitor part proposed for replacement by 0007 | Why this UI framework and mobile approach, and what do we accept with it?                  |
| [0003](0003-persistence-postgresql.md)        | Persistence           | Accepted | PostgreSQL 18.x                                                                                 | Why this database, and what do we accept with it?                                          |
| [0004](0004-access-layer-prisma.md)           | Database access layer | Accepted | Prisma 7.10.x                                                                                   | Why this ORM over plain SQL, and what do we accept with it?                                |
| [0005](0005-workflow-engine-node-contract.md) | Workflow engine       | Proposed | Our interpreter behind one Service contract, a fixed workflow tree                              | How does a Service plug into the engine, and why not a graph or an engine product?         |
| [0006](0006-hooks-in-process-polling.md)      | Hooks                 | Proposed | In-process polling every 60 s; each event recorded as a waiting run before it runs              | How does the server notice an Action with no client open, and why not webhooks or a queue? |
| [0007](0007-android-capacitor-9.md)           | Android wrapper       | Proposed | Capacitor 9.2.x, Android 8.0 and later; replaces 0002's Capacitor 8                             | Why leave Capacitor 8, and which phones do we lose?                                        |
