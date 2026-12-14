# Workflow model and failure semantics

What the subject fixes (6 bounds, validation at save, data between nodes): [`../subject/SUBJECT.md`](../subject/SUBJECT.md#workflows). Below, what we decide; each row is a rule the engine applies everywhere and a test covers. This page is the one place for these rules: code comments, the guide and the ADR link here. Where the engine sits in the server: [Server internals](README.md#server-internals). Why it is built this way: [ADR 0005](../adr/0005-workflow-engine-node-contract.md) (proposed).

## Workflow format

A tree, not a graph: a trigger, a chain of reactions, then at most one condition with two branches. One TypeBox schema, [`server/src/engine/workflow/format.ts`](../../server/src/engine/workflow/format.ts), validates the requests, describes the document in the OpenAPI and gives the TypeScript types, so the server and the client never hold a second copy.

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

| Subject bound                      | Held by                                                                            |
| ---------------------------------- | ---------------------------------------------------------------------------------- |
| 1. The normal chain is linear      | `steps` is a list                                                                  |
| 2. A condition has two successors  | `then` and `else`                                                                  |
| 3. At most one condition, unnested | `condition` is one field; a branch holds reactions only                            |
| 4. Branches end, never merge       | nothing comes after `condition`                                                    |
| 5. No condition, one reaction      | `condition: null`, `steps` of one                                                  |
| 6. At least four, no maximum       | `steps`, `then`, `else` are lists, capped at 50 each so a save stays small (below) |

The builder's form is a step list: see [Builder form](#builder-form). Whatever the form, it edits this tree: the trigger first, `steps` in order, the condition wrapping `then` and `else`, a key path inserted in a parameter.

## Storage

| Rule                                                                                     | Why                                                                                       |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| One workflow = one JSON document (PostgreSQL `jsonb`), not one row per node              | Checked and saved as a whole: valid or not saved at all; schema to agree in B1 (#104)     |
| Each run keeps a copy of the document it started with                                    | Editing a workflow never changes a run in progress; the run history shows what really ran |
| The document holds no credential: a node uses its owner's account for the node's Service | Reading or copying a workflow never exposes an account                                    |
| `version` in every document                                                              | A later shape change migrates stored workflows instead of breaking them                   |

## Our decisions

| Question                                                                                     | Decision                                                                                                                                                                                                                                                                 | Why                                                                                                                                                                 | ADR                           |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Is an empty branch valid?                                                                    | Yes: an empty branch ends the run                                                                                                                                                                                                                                        | "If the subject contains X, do this, else nothing" is a real use case                                                                                               | 0005                          |
| Can a condition come first, or last?                                                         | First: yes, right after the trigger (`steps` empty). Last: always, nothing may follow it                                                                                                                                                                                 | Bounds 3 and 4                                                                                                                                                      | 0005                          |
| Node ids                                                                                     | `trigger`, then `node_<n>` given by the builder, unique in the workflow, kept when the node moves, never reused                                                                                                                                                          | Moving a block must not make a key path point to another node                                                                                                       | 0005                          |
| Key path syntax, allowed characters                                                          | `{{ <node id>.<key> }}`; ids and keys: a lowercase letter, then lowercase letters, digits, `_`; spaces in braces optional                                                                                                                                                | One flat level keeps the check at save a lookup in the declared keys                                                                                                | 0005                          |
| Malformed key path (`{{ Trigger.from }}`, `{{ a.b.c }}`, an unclosed `{{`)                   | Rejected at save: every `{{` opens a key path. A literal `{{` cannot be written                                                                                                                                                                                          | A typo must not be sent as text; no escape rule keeps substitution simple                                                                                           | 0005                          |
| Where key paths may appear                                                                   | Text parameter: text and key paths mixed. Number or yes/no parameter: a constant, or exactly one key path to a key of that type. Trigger parameters: constants only                                                                                                      | A number field never receives text it cannot read; nothing runs before the trigger                                                                                  | 0005                          |
| A number or yes/no value inserted in text                                                    | Decimal text (`42`, `3.5`), `true` or `false`                                                                                                                                                                                                                            | One rule, the same on every Service                                                                                                                                 | 0005                          |
| Condition operators, and the types they compare                                              | `equals`, `not_equals` (any type), `contains` (text), `greater_than`, `less_than` (numbers)                                                                                                                                                                              | Built into the engine: no Service owns a comparison                                                                                                                 | 0005                          |
| Value missing at run time: fail the run, empty value, or skip                                | The node fails and the run stops; the run records which key was missing                                                                                                                                                                                                  | Deterministic and visible; an empty value could send an empty message without anyone knowing                                                                        | 0005                          |
| Workflow edited while one of its runs is in progress                                         | The run finishes on its copy; the next event uses the new version                                                                                                                                                                                                        | See Storage                                                                                                                                                         | 0005                          |
| First poll of a trigger                                                                      | Returns no event, only a cursor marking "now"                                                                                                                                                                                                                            | Enabling a workflow must not fire it once per old email or issue                                                                                                    | 0005                          |
| Workflow re-enabled, or its trigger edited (type or parameters)                              | Cursor and seen events reset: the next poll is a first poll, so events from while it was off are skipped                                                                                                                                                                 | A cursor written by another Action means nothing; firing a backlog would surprise the user                                                                          | 0005                          |
| A parameter with fixed choices                                                               | Save rejects any value outside them                                                                                                                                                                                                                                      | The builder shows a list, so `minutes`, `min` and `Minutes` never coexist                                                                                           | 0005                          |
| A workflow with no reaction                                                                  | Rejected at save: the workflow holds at least one reaction, and a condition has at least one non-empty branch                                                                                                                                                            | A workflow that does nothing, or a test that changes nothing, is a mistake                                                                                          | 0005                          |
| A node of the wrong kind in a slot                                                           | Rejected at save: `trigger` holds an Action; `steps`, `then` and `else` hold REActions                                                                                                                                                                                   | A Service declares them in separate lists, `actions` and `reactions`, each with its own method: `poll` or `run`                                                     | 0005                          |
| Condition types                                                                              | `right` has the type of `left`'s key. Text: `equals`, `not_equals`, `contains`, ignoring case. Numbers: all but `contains`. Yes/no: `equals`, `not_equals`                                                                                                               | "Subject contains invoice" must match "Invoice"; any other pair is rejected at save                                                                                 | 0005                          |
| The condition's `left` is missing at run time                                                | The missing-value rule: the run stops at the condition, neither branch runs                                                                                                                                                                                              | Taking `else` would act on a value nobody saw                                                                                                                       | 0005                          |
| A stored workflow no longer matches the registry (node type removed, new required parameter) | Enabling it runs the save check again and refuses. A run checks its copy first: if it fails, the run fails with code `workflow_outdated` and the workflow is disabled, for the user to edit                                                                              | One failed run, then silence, instead of a failure every poll. Avoided upstream: a shipped node type is never renamed, a new parameter is optional or has a default | 0005                          |
| An optional published key (an email's CC) is referenced                                      | Allowed at save; when absent at run time, the missing-value rule applies                                                                                                                                                                                                 | The user decides whether the workflow should depend on it                                                                                                           | 0005                          |
| A reaction fails: stop, continue, or retry                                                   | Stop: the step and the run fail, no later step or branch runs; no retry before ENG-RETRY (Final)                                                                                                                                                                         | A later step would often need the failed step's values; a retry could post twice without idempotency                                                                | executor B4 (#108), ENG-RETRY |
| Run states and transitions                                                                   |                                                                                                                                                                                                                                                                          |                                                                                                                                                                     | run recording H2 (#119)       |
| Two occurrences of an Action at once: order, concurrency                                     | Each becomes its own run, in the order the Action returned them; runs execute one at a time, oldest first                                                                                                                                                                | Simple to reason about; a slow run waits at most its steps' deadlines ([ADR 0006](../adr/0006-hooks-in-process-polling.md))                                         | hooks B4 (#108), H1 (#114)    |
| Save errors returned: format, first or all                                                   | All, as `fields`: each faulty place of the document (`steps.0.params.message`) maps to one code, the first found there. A fault of the shape (a second condition, an unknown field) is a `400 VALIDATION_FAILED`; a workflow that cannot run is a `422 WORKFLOW_INVALID` | The builder marks every faulty field after one save instead of one per attempt; a 400 is a client bug, a 422 is something the user fixes                            | workflow API W1 (#113)        |
| A parameter left out                                                                         | Valid when the Service declares a default (the executor fills it in); `param_required` when it has none                                                                                                                                                                  | The contract says the default is what a stored workflow without the parameter runs with                                                                             | workflow API W1 (#113)        |
| A key path in a parameter with fixed choices                                                 | Refused: such a parameter takes one of its choices as a constant (`invalid_choice`)                                                                                                                                                                                      | A list of choices cannot be checked against a value known only at run time                                                                                          | workflow API W1 (#113)        |
| A workflow edited while it is on                                                             | Allowed: it keeps its id and its on/off state, and the next event uses the new version. Editing the trigger (type or parameters) resets its cursor and seen events, as switching on does                                                                                 | Forcing "switch off first" adds a step for nothing; the reset keeps the cursor of the old trigger from reaching the new one                                         | workflow API W1 (#113)        |
| Switching on, and the engine                                                                 | The API stores `enabled` and resets the trigger state; the hook loop reads it from PostgreSQL once H1 and H2 replace the in-memory store                                                                                                                                 | The workflow API lands before the PostgreSQL engine store                                                                                                           | hooks H1 (#114)               |

## Node types

Each Service is one folder under `server/src/services/` declaring its Actions and REActions against [`server/src/engine/contract/contract.ts`](../../server/src/engine/contract/contract.ts), listed in [`server/src/services/index.ts`](../../server/src/services/index.ts). How to add one: [`HOWTOCONTRIBUTE.md` § 6](../../HOWTOCONTRIBUTE.md#server-add-a-workflow-node-type).

| Kind      | Configuration                        | Published keys              | Checked at save                                                                                                                                    |
| --------- | ------------------------------------ | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| trigger   | `params` declared by its node type   | `outputs` of each event     | type registered and an Action, required params present, param types and choices, constants only, the node's `validate`                             |
| reaction  | `params` declared by its node type   | `outputs` returned by `run` | type registered and a REAction, the same checks, plus each key path: well formed, node exists, runs earlier, declares the key, type fits the param |
| condition | `left`, `operator`, `right` (engine) | none                        | `left` as a key path above; `operator` and `right` fit the type of `left`                                                                          |

"Runs earlier" means the trigger, a step before this one, or an earlier node of the same branch; a node of the other branch never qualifies. Save errors follow the API's error shape (#127): `fields` maps each faulty place to a code the client translates (`key_path_malformed`, `invalid_topic`…).

What the engine guarantees a node, and what a node must do:

| Rule                                                                                                                                            | Why                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `ctx.fetch` reaches only the Service's `origins`, follows no redirect to another origin, and adds the owner's credentials for an OAuth2 Service | A URL from a parameter or a key path can never receive the token             |
| First poll (`cursor` null): no event, only a cursor marking "now"                                                                               | See "First poll of a trigger" above                                          |
| Return every declared output, optional ones excepted, and only those                                                                            | Later nodes were accepted at save on that declaration                        |
| Throw when the Service refuses (`!response.ok`) or answers unexpectedly                                                                         | The step fails visibly instead of passing empty values on                    |
| Encode every parameter put in a URL (`encodeURIComponent`)                                                                                      | A substituted value must never change the path                               |
| Pass `ctx.idempotencyKey` (`<run id>:<node id>`) when the Service accepts one                                                                   | A retried or replayed step must not post or create twice                     |
| Keys are flat: `file_name`, not an object `file` with a `name`                                                                                  | Key paths are one level deep                                                 |
| Never read the database, the environment, the workflow or other nodes                                                                           | The node gets its parameters and returns values; lint enforces the first two |
| Never log or return a token or a whole response                                                                                                 | Third-party tokens never reach a client, a log or the repository             |

## Workflow API and save check

Routes: [`server/src/api/workflows.ts`](../../server/src/api/workflows.ts). Save check: [`server/src/engine/workflow/validate.ts`](../../server/src/engine/workflow/validate.ts), a pure function of the document and the registry. Store: [`server/src/workflows/store.ts`](../../server/src/workflows/store.ts). Every route needs a session and reaches only the caller's workflows.

| Route                          | Does                                                                              | Answers                 |
| ------------------------------ | --------------------------------------------------------------------------------- | ----------------------- |
| `POST /workflows`              | Saves a new workflow, disabled                                                    | 201; 400; 401; 422      |
| `GET /workflows`               | Lists the caller's workflows, newest first                                        | 200; 401                |
| `GET /workflows/{id}`          | Reads one                                                                         | 200; 400; 401; 404      |
| `PUT /workflows/{id}`          | Replaces the name and the document                                                | 200; 400; 401; 404; 422 |
| `DELETE /workflows/{id}`       | Deletes it, its runs and its trigger state                                        | 204; 400; 401; 404      |
| `POST /workflows/{id}/enable`  | Switches on, after the save check runs again                                      | 200; 400; 401; 404; 422 |
| `POST /workflows/{id}/disable` | Switches off, with no check: a workflow that cannot run may still be switched off | 200; 400; 401; 404      |

```mermaid
flowchart LR
  R[request] --> S{shape valid?<br/>TypeBox schema}
  S -->|no| E400[400 VALIDATION_FAILED]
  S -->|yes| C{can it run?<br/>validateWorkflow + registry}
  C -->|no| E422[422 WORKFLOW_INVALID<br/>fields: place → code]
  C -->|yes| T[store, filtered by the caller]
  T -->|not the caller's| E404[404 WORKFLOW_NOT_FOUND]
  T -->|ok| OK[200 / 201]
```

Another user's workflow is a 404, the same answer as a missing one, so an id reveals nothing. An id that is not a UUID is a 400. Without a session, every route is a 401.

| Shape rule of the request validator                                                                                                 | Why                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Unknown fields are refused (`removeAdditional: false`), for every route of the app, not only these                                  | Fastify's default deletes a forbidden field and goes on: a second `condition` would be saved without it  |
| Types are never converted (`coerceTypes: false`)                                                                                    | The default turns `5` into `"5"` in a `string \| number \| boolean` value, and the save check refuses it |
| At most 50 reactions in `steps`, in `then` and in `else`; 50 parameters a node; 2000 characters a text; 64 a name or parameter name | One save stays small: one run queue serves every user                                                    |
| A workflow name has a visible character; no text of the document or name holds a NUL (`\u0000`) or half of a surrogate pair         | PostgreSQL refuses them, which would answer 500 instead of 400; a whole pair (an emoji) is accepted      |
| A reaction is called `node_<n>`                                                                                                     | `trigger` and `condition` are the ids the executor uses in run records                                   |

Codes in `fields` (a place is a path in the document: `trigger.type`, `steps.0.params.text`, `condition.then.1.id`, `condition.left`). The client translates them; a node's own `validate` adds its own codes at `<node>.params.<param>`.

| Place checked | Codes                                                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Node          | `unknown_node_type`, `wrong_node_kind` (an Action as a step, a REAction as the trigger)                                                  |
| Parameter     | `param_required`, `unknown_param`, `invalid_param_type`, `invalid_choice`                                                                |
| Key path      | `key_path_malformed`, `key_path_unclosed`, `key_path_in_trigger`, `unknown_node`, `node_not_earlier`, `unknown_key`, `key_type_mismatch` |
| Condition     | `operator_not_for_type`, `right_type_mismatch`, `empty_condition`                                                                        |
| Document      | `no_reaction`, `duplicate_node_id`, `invalid_node_id`                                                                                    |

## Builder form

The web builder ([`client/src/web/builder/`](../../client/src/web/builder/), screen [`WorkflowEdit.tsx`](../../client/src/web/screens/WorkflowEdit.tsx)) is a **step list**: one column of cards, the trigger, the reactions in order with Move up, Move down and Remove buttons, then the condition holding two lists. W2 (#118) chose it among three forms:

| Form                       | For                                                                                                                                             | Against                                                                                                                               |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Step list** (chosen)     | Matches the document one to one: a save error's path (`steps.0.params.text`) names a card; keyboard-only and screen-reader friendly; no library | Less visual than a canvas                                                                                                             |
| Drag-and-drop blocks       | The most familiar picture of an automation                                                                                                      | WCAG 2.2 requires an alternative to dragging (2.5.7), which is the buttons above; a library or much custom code; beyond the 9 h of W2 |
| Wizard (one page per part) | Simple to build and to read                                                                                                                     | Editing later is tedious: moving a reaction or inserting a key path from an earlier step spans pages                                  |

The tree is why a list is enough: the subject allows one condition, unnested, so there is at most one split and no branch ever merges. A graph would need a canvas; this does not.

```mermaid
flowchart TB
  N[Name] --> T[Trigger: one Action of about.json]
  T --> S[Steps: reactions in order<br/>Move up, Move down, Remove]
  S --> C{Condition?}
  C -->|none| SAVE[Save: POST or PUT /workflows]
  C -->|one| TH[If true: reactions]
  C --> EL[Otherwise: reactions]
  TH --> SAVE
  EL --> SAVE
  SAVE -->|422 fields| ERR[each error on its card, listed in a summary]
```

| Choice                                     | Decision                                                                                                                                                                                      | Why                                                                                                        |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| The builder's data                         | `about.json` for the node types, in both languages; the saved workflow for an edit                                                                                                            | The client holds no copy of a Service's declaration                                                        |
| Where the state lives                      | A pure model (`model.ts`: the draft and the functions that change it) under a thin Solid layer                                                                                                | The rules (ids, which keys a place may read) are tested without a screen                                   |
| Node ids                                   | `node_<n>` counting up from `node_2`, never reused after a removal; a loaded workflow continues after its highest                                                                             | A key path must never point to another node than the one it named                                          |
| A new node                                 | Starts from its Service's defaults; a required parameter with fixed choices starts on its first choice; any other parameter is left out                                                       | A missing value is reported by the save as `param_required`, never read as an empty text                   |
| Control of a parameter                     | Fixed choices: a list. Text: a field. Number: a field. Yes/no: a list                                                                                                                         | The declaration decides, so the builder cannot produce a value the save refuses for its kind               |
| Inserting a key path                       | A list under the text field, offering the keys the nodes before it declare; the pick is appended to the text. A number or yes/no parameter takes one key of its type instead of a fixed value | The builder offers only what the save accepts: "runs earlier" and the type of the key (see Node types)     |
| The trigger's parameters                   | Fixed values only: no key list                                                                                                                                                                | Nothing runs before the trigger                                                                            |
| The condition                              | Starts on the first key published before it; the operators offered are those of its type; a new key of another type resets the operator and the value                                         | The save refuses an operator or a value that does not fit the key's type                                   |
| Where a save error goes                    | The place in its path is a node and a field; the field shows the message, the node shows an error about itself (unknown type), and a summary lists all, leading to the field                  | The server names every faulty place at once ([Workflow API and save check](#workflow-api-and-save-check))  |
| Errors without a server                    | A missing name or trigger, or an emptied number to compare with, is refused before sending (`name_required`, `trigger_required`, `right_required`)                                            | Nothing useful to ask the server                                                                           |
| A code the builder has no sentence for     | The general "this value is not accepted"                                                                                                                                                      | A node's own check (`validate`) may add codes the client does not know                                     |
| Errors after a change of structure         | Moving, removing or adding a node, or choosing another trigger, clears the last save's errors; a link to a node itself (`steps.0.type`, `.id`) focuses the card's heading                     | An error's path names a place of the document that was sent; after the change the place holds another node |
| Removing a reaction or the condition       | Focus goes to the card that took its place, else to the add list (or the button that adds the condition)                                                                                      | WCAG 2.4.3: focus must not fall back to the page                                                           |
| A number field                             | Keeps what is typed (`1.`); an empty field holds no number, and an emptied condition value is refused before sending                                                                          | Writing the number back would rewrite the text under the cursor                                            |
| While a save runs                          | Everything above the save button is `inert`; focus returns to the field it was in                                                                                                             | An edit made meanwhile would be shown as saved without being it, or be lost after a creation               |
| A parameter the Service no longer declares | Dropped when the workflow is loaded                                                                                                                                                           | The form hides it, and the save would refuse it (`unknown_param`) where the user cannot fix it             |
| Moving a reaction                          | Buttons that swap it with its neighbour; the id stays; focus stays on the button                                                                                                              | A keyboard user must not start over after each move                                                        |
| Out of scope                               | The list of workflows, the on/off switch and the run history (#120); connecting a Service account (S1)                                                                                        | Other slices own them                                                                                      |

## Run lifecycle

State diagram (Mermaid `stateDiagram-v2`) once the run states are decided (H2, #119).

## Failure semantics

| Failure                                                                         | What the user sees (web, mobile)                                                                                       | Recorded                                 | Retried                    |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------- |
| A key path has no value                                                         | Run failed at that node, with the missing key (`missing_value`); at the condition, neither branch runs                 | node, key, time                          | no                         |
| The workflow no longer matches the registry                                     | Run failed with `workflow_outdated`; workflow disabled                                                                 | node, code, time                         | no                         |
| A reaction throws (the Service refuses, an unexpected answer)                   | Run failed at that node, with the node's message (`node_failed`)                                                       | node, message, time                      | no (ENG-RETRY)             |
| A poll or a step takes more than 30 s                                           | For a step: run failed at that node (`node_timeout`). For a poll: nothing; the next poll retries from the same cursor  | node, code, time; a poll: the server log | a poll: at the next period |
| A node returns outputs against its declaration                                  | Run failed at that node (`invalid_output`): a Service bug                                                              | node, which output, time                 | no                         |
| The server stops during a step                                                  | Run failed at that node (`interrupted`), never run twice                                                               | node, code, time                         | no (ENG-RETRY)             |
| The owner's account on the node's Service is missing, dead or its token refused | Run failed at that node (`not_connected`): connect the account again. For a poll: nothing; polls resume once connected | node, code, time; a poll: the server log | a poll: at the next period |
