# Workflow model and failure semantics

What the subject fixes (6 bounds, validation at save, data between nodes): [`../subject/SUBJECT.md`](../subject/SUBJECT.md#workflows). Below, what we decide; each row is a rule the engine applies everywhere and a test covers. Where the engine sits in the server: [Server internals](README.md#server-internals). Why it is built this way: [ADR 0005](../adr/0005-workflow-engine-node-contract.md) (proposed).

## Workflow format

A tree, not a graph: a trigger, a chain of reactions, then at most one condition with two branches. Types: [`server/src/engine/format.ts`](../../server/src/engine/format.ts).

```json
{
  "version": 1,
  "trigger": { "id": "trigger", "type": "gmail.new_email", "params": {} },
  "steps": [
    {
      "id": "node_2",
      "type": "discord.send_message",
      "params": { "channel": "general", "message": "Mail from {{ trigger.from }}" }
    }
  ],
  "condition": {
    "left": { "node": "trigger", "key": "subject" },
    "operator": "contains",
    "right": "invoice",
    "then": [{ "id": "node_3", "type": "drive.save_file", "params": {} }],
    "else": []
  }
}
```

| Subject bound                      | Held by                                                  |
| ---------------------------------- | -------------------------------------------------------- |
| 1. The normal chain is linear      | `steps` is a list                                        |
| 2. A condition has two successors  | `then` and `else`                                        |
| 3. At most one condition, unnested | `condition` is one field; a branch holds reactions only  |
| 4. Branches end, never merge       | nothing comes after `condition`                          |
| 5. No condition, one reaction      | `condition: null`, `steps` of one                        |
| 6. At least four, no maximum       | `steps`, `then`, `else` are lists without a length limit |

The web builder is block-based: the trigger is the top block, `steps` the stacked blocks, the condition an if/else block wrapping `then` and `else`, a key path a value block dropped in a parameter slot. The format maps one-to-one onto those blocks.

## Storage

| Rule                                                                                     | Why                                                                                       |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| One workflow = one JSON document (PostgreSQL `jsonb`), not one row per node              | Checked and saved as a whole: valid or not saved at all; schema to agree in B1 (#104)     |
| Each run keeps a copy of the document it started with                                    | Editing a workflow never changes a run in progress; the run history shows what really ran |
| The document holds no credential: a node uses its owner's account for the node's Service | Reading or copying a workflow never exposes an account                                    |
| `version` in every document                                                              | A later shape change migrates stored workflows instead of breaking them                   |

## Our decisions

| Question                                                                   | Decision                                                                                                                                                            | Why                                                                                          | ADR                           |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------- |
| Is an empty branch valid?                                                  | Yes: an empty branch ends the run                                                                                                                                   | "If the subject contains X, do this, else nothing" is a real use case                        | 0005                          |
| Can a condition come first, or last?                                       | First: yes, right after the trigger (`steps` empty). Last: always, nothing may follow it                                                                            | Bounds 3 and 4                                                                               | 0005                          |
| Node ids                                                                   | `trigger`, then `node_<n>` given by the builder, unique in the workflow, kept when the node moves, never reused                                                     | Moving a block must not make a key path point to another node                                | 0005                          |
| Key path syntax, allowed characters                                        | `{{ <node id>.<key> }}`; ids and keys: a lowercase letter, then lowercase letters, digits, `_`; spaces in braces optional                                           | One flat level keeps the check at save a lookup in the declared keys                         | 0005                          |
| Malformed key path (`{{ Trigger.from }}`, `{{ a.b.c }}`, an unclosed `{{`) | Rejected at save: every `{{` opens a key path. A literal `{{` cannot be written                                                                                     | A typo must not be sent as text; no escape rule keeps substitution simple                    | 0005                          |
| Where key paths may appear                                                 | Text parameter: text and key paths mixed. Number or yes/no parameter: a constant, or exactly one key path to a key of that type. Trigger parameters: constants only | A number field never receives text it cannot read; nothing runs before the trigger           | 0005                          |
| A number or yes/no value inserted in text                                  | Decimal text (`42`, `3.5`), `true` or `false`                                                                                                                       | One rule, the same on every Service                                                          | 0005                          |
| Condition operators, and the types they compare                            | `equals`, `not_equals` (any type), `contains` (text), `greater_than`, `less_than` (numbers)                                                                         | Built into the engine: no Service owns a comparison                                          | 0005                          |
| Value missing at run time: fail the run, empty value, or skip              | The node fails and the run stops; the run records which key was missing                                                                                             | Deterministic and visible; an empty value could send an empty message without anyone knowing | 0005                          |
| Workflow edited while one of its runs is in progress                       | The run finishes on its copy; the next event uses the new version                                                                                                   | See Storage                                                                                  | 0005                          |
| First poll of a trigger                                                    | Returns no event, only a cursor marking "now"                                                                                                                       | Enabling a workflow must not fire it once per old email or issue                             | 0005                          |
| Workflow re-enabled, or its trigger edited (type or parameters)            | Cursor and seen events reset: the next poll is a first poll, so events from while it was off are skipped                                                            | A cursor written by another Action means nothing; firing a backlog would surprise the user   | 0005                          |
| A parameter with fixed choices                                             | Save rejects any value outside them                                                                                                                                 | The builder shows a list, so `minutes`, `min` and `Minutes` never coexist                    | 0005                          |
| An optional published key (an email's CC) is referenced                    | Allowed at save; when absent at run time, the missing-value rule applies                                                                                            | The user decides whether the workflow should depend on it                                    | 0005                          |
| A reaction fails: stop, continue, or retry                                 |                                                                                                                                                                     |                                                                                              | executor B4 (#108), ENG-RETRY |
| Run states and transitions                                                 |                                                                                                                                                                     |                                                                                              | run recording H2 (#119)       |
| Two occurrences of an Action at once: order, concurrency                   |                                                                                                                                                                     |                                                                                              | hooks H1 (#114)               |
| Save errors returned: format, first or all                                 |                                                                                                                                                                     |                                                                                              | workflow API W1 (#113)        |

## Node types

Each Service is one folder under `server/src/services/` declaring its Actions and REActions against [`server/src/engine/contract.ts`](../../server/src/engine/contract.ts), and one line in [`server/src/services/index.ts`](../../server/src/services/index.ts). How to add one: [`HOWTOCONTRIBUTE.md` § 6](../../HOWTOCONTRIBUTE.md#server-add-a-workflow-node-type).

| Kind      | Configuration                        | Published keys              | Checked at save                                                                                          |
| --------- | ------------------------------------ | --------------------------- | -------------------------------------------------------------------------------------------------------- |
| trigger   | `params` declared by its node type   | `outputs` of each event     | type registered, required params present, param types and choices, constants only, the node's `validate` |
| reaction  | `params` declared by its node type   | `outputs` returned by `run` | same, plus each key path: well formed, node exists, runs earlier, declares the key, type fits the param  |
| condition | `left`, `operator`, `right` (engine) | none                        | `left` as a key path above; operator fits the type of `left`                                             |

"Runs earlier" means the trigger, a step before this one, or an earlier node of the same branch; a node of the other branch never qualifies.

The engine knows a node only through its declaration: id, texts in both languages, `params`, `outputs`, an optional `validate`, then `poll` or `run`. A node never knows the workflow, the other nodes, the run or the database: it gets substituted parameters and a context (`fetch` limited to its Service's origins with credentials added, timeout signal, log, and for a reaction an idempotency key) and returns plain values.

## Run lifecycle

State diagram (Mermaid `stateDiagram-v2`) once the run states are decided (H2, #119).

## Failure semantics

| Failure                 | What the user sees (web, mobile)              | Recorded        | Retried |
| ----------------------- | --------------------------------------------- | --------------- | ------- |
| A key path has no value | Run failed at that node, with the missing key | node, key, time | no      |
