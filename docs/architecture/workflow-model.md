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
      "params": { "message": "Mail from {{ trigger.from }}" }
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

## The builder's form

The web builder (W2, #118) stacks blocks in one column, in the order they run. The user never places a block: the stack is laid out by the builder, so every state the user can reach is a valid tree. Code: [`client/src/web/builder/`](../../client/src/web/builder/), rules in `model.ts`. The screen at `/workflows/new` ([`WorkflowBuilder.tsx`](../../client/src/web/screens/WorkflowBuilder.tsx)) loads `GET /about.json` and is the parent route of the two pages, which share its draft.

```mermaid
flowchart LR
  S["Stack: /workflows/new<br/>cards with a Service and an Action"] -->|"click a card"| B["Block page: /workflows/new/&lt;block&gt;<br/>Service, Action, parameters, move, remove"]
  B -->|"Back to the workflow"| S
  S -->|"Save"| API[("Server")]
```

Save ([`workflowsApi.ts`](../../client/src/web/screens/workflowsApi.ts)) creates the workflow with `POST /workflows`, then replaces that same one with `PUT /workflows/{id}`, so pressing it again makes no copy. It is created disabled: the user turns it on in the workflow list. Limit: if the answer to the first save is lost on the network, saving again creates a second one.

A stored workflow opens again from the list, at `/workflows/{id}/edit`: the same builder, filled from the document, where Save replaces that workflow. Each card shows the values filled in, so the whole chain reads from the stack.

```mermaid
flowchart TD
  T[Trigger block] --> P0(("+"))
  P0 --> S1[Step 1] --> P1(("+"))
  P1 -->|"step, or the condition (once)"| C[Condition block]
  C --> Y["If true: + then steps"]
  C --> N["Otherwise: + then steps"]
```

| Question                    | Decision                                                                                                                                                                                                                                                                   | Why                                                                                                                                      |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Form                        | A vertical stack of blocks: the trigger, the steps, then the condition with its two branches one under the other                                                                                                                                                           | It is the tree above, drawn as it is: no layout to compute, no arrow to route, and nothing the user can place that the save would refuse |
| A block                     | On the stack, a card with only its Service (mark and name) and the Action or REAction chosen. Clicking it opens the block's own page: the Service and Action choice, then its parameters. A trigger offers only Services with Actions, a step only Services with REActions | `about.json` groups nodes by Service; the server refuses a node of the wrong kind in a slot (`wrong_node_kind`), so it is never offered  |
| Where a block is edited     | On a page of its own (`/workflows/new/<block>`), opened from its card. One parent route keeps the draft, so going back to the stack loses nothing                                                                                                                          | The stack stays a map of the workflow, as short as its blocks; the fields of a block are never more than one click away                  |
| The "+"                     | Between two blocks, and at the start of each branch. It adds a step. At the end of the chain it first asks "step or condition?"; the condition is offered once and never inside a branch                                                                                   | Bounds 3 and 4: one condition, nothing after it. A "+" in the middle would have to decide where the later steps go                       |
| Moving and removing         | Up and down buttons and remove, on the block's page; a removal returns to the stack. A block never changes list (`steps`, `then`, `else`). Each action is announced in a live region and the keyboard goes to a known block                                                | Buttons work by keyboard and screen reader with no second path; a block keeps its `node_<n>` id when it moves, so key paths stay true    |
| Key paths                   | Never typed: a text parameter has a list of the keys published by the blocks before it, and picking one writes `{{ node.key }}`. Only text parameters take key paths in the builder                                                                                        | The list holds exactly what the save accepts (earlier nodes, declared keys), so `key_path_malformed` and `node_not_earlier` need a typo  |
| Moving a block that is used | Not rewritten: a key path that now points at a later or removed block stays in the text and the save reports it on that block (`node_not_earlier`, `unknown_node`)                                                                                                         | The builder never edits what the user wrote; the server's check is the one place the rule lives                                          |
| Save errors                 | The server answers all faulty places at once (`fields`); each place (`steps.0.params.message`) is read as a block and a parameter, shown as a sentence on the block's card and on that field of its page, and the first card takes the keyboard                            | One save shows every fault instead of one per attempt. A block with no Action yet is flagged by the builder and nothing is sent          |

Rejected "for this project":

| Form                           | Why not                                                                                                                                                                |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Free canvas (nodes and arrows) | The format is a tree: a canvas lets the user draw a graph the save refuses, and dragging needs a second, keyboard way anyway (WCAG 2.5.7)                              |
| Fields inside each card        | The first version did this: a trigger, two steps and a condition made a page of 3 600 px with a dozen fields, and the stack no longer showed the shape of the workflow |
| Wizard, one step per screen    | Hides the chain: a key path is chosen by looking at the earlier blocks                                                                                                 |

| Cost or limit                                                                                                            | How we survive it                                                                               |
| ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| A number or yes/no parameter takes a constant only, though the server also accepts one key path of the right type        | No MVP use case needs it; the text parameters carry the values                                  |
| A Service's mark is its first letter in a tile                                                                           | The tile has the Service's colour until a logo is bundled; the name is always written beside it |
| The draft lives in memory: a reload, or leaving the builder, loses it; a block's page opened after a reload has no block | The page returns to the stack; only unsaved changes are lost: a saved workflow reopens          |
| No move between `then` and `else`                                                                                        | Remove the block and add it where it belongs                                                    |
| The condition cannot be added in the middle of the chain                                                                 | Add it at the end; reorder the steps first                                                      |

## Storage

| Rule                                                                                     | Why                                                                                       |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| One workflow = one JSON document (PostgreSQL `jsonb`), not one row per node              | Checked and saved as a whole: valid or not saved at all                                   |
| Each run keeps a copy of the document it started with                                    | Editing a workflow never changes a run in progress; the run history shows what really ran |
| The document holds no credential: a node uses its owner's account for the node's Service | Reading or copying a workflow never exposes an account                                    |
| `version` in every document                                                              | A later shape change migrates stored workflows instead of breaking them                   |

## Our decisions

| Question                                                                                     | Decision                                                                                                                                                                                                     | Why                                                                                                                                                                 | ADR                           |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Is an empty branch valid?                                                                    | Yes: an empty branch ends the run                                                                                                                                                                            | "If the subject contains X, do this, else nothing" is a real use case                                                                                               | 0005                          |
| Can a condition come first, or last?                                                         | First: yes, right after the trigger (`steps` empty). Last: always, nothing may follow it                                                                                                                     | Bounds 3 and 4                                                                                                                                                      | 0005                          |
| Node ids                                                                                     | `trigger`, then `node_<n>` given by the builder, unique in the workflow, kept when the node moves, never reused                                                                                              | Moving a block must not make a key path point to another node                                                                                                       | 0005                          |
| Key path syntax, allowed characters                                                          | `{{ <node id>.<key> }}`; ids and keys: a lowercase letter, then lowercase letters, digits, `_`; spaces in braces optional                                                                                    | One flat level keeps the check at save a lookup in the declared keys                                                                                                | 0005                          |
| Malformed key path (`{{ Trigger.from }}`, `{{ a.b.c }}`, an unclosed `{{`)                   | Rejected at save: every `{{` opens a key path. A literal `{{` cannot be written                                                                                                                              | A typo must not be sent as text; no escape rule keeps substitution simple                                                                                           | 0005                          |
| Where key paths may appear                                                                   | Text parameter: text and key paths mixed. Number or yes/no parameter: a constant, or exactly one key path to a key of that type. Trigger parameters: constants only                                          | A number field never receives text it cannot read; nothing runs before the trigger                                                                                  | 0005                          |
| A number or yes/no value inserted in text                                                    | Decimal text (`42`, `3.5`), `true` or `false`                                                                                                                                                                | One rule, the same on every Service                                                                                                                                 | 0005                          |
| Condition operators, and the types they compare                                              | `equals`, `not_equals` (any type), `contains` (text), `greater_than`, `less_than` (numbers)                                                                                                                  | Built into the engine: no Service owns a comparison                                                                                                                 | 0005                          |
| Value missing at run time: fail the run, empty value, or skip                                | The node fails and the run stops; the run records which key was missing                                                                                                                                      | Deterministic and visible; an empty value could send an empty message without anyone knowing                                                                        | 0005                          |
| Workflow edited while one of its runs is in progress                                         | The run finishes on its copy; the next event uses the new version                                                                                                                                            | See Storage                                                                                                                                                         | 0005                          |
| First poll of a trigger                                                                      | Returns no event, only a cursor marking "now"                                                                                                                                                                | Enabling a workflow must not fire it once per old email or issue                                                                                                    | 0005                          |
| Workflow re-enabled, or its trigger edited (type or parameters)                              | Cursor and seen events reset: the next poll is a first poll, so events from while it was off are skipped                                                                                                     | A cursor written by another Action means nothing; firing a backlog would surprise the user                                                                          | 0005                          |
| A parameter with fixed choices                                                               | Save rejects any value outside them, and a key path in the parameter: its value is unknown until run time                                                                                                    | The builder shows a list, so `minutes`, `min` and `Minutes` never coexist; a value from elsewhere could not be checked against it                                   | 0005                          |
| A workflow with no reaction                                                                  | Rejected at save: the workflow holds at least one reaction, and a condition has at least one non-empty branch                                                                                                | A workflow that does nothing, or a test that changes nothing, is a mistake                                                                                          | 0005                          |
| A node of the wrong kind in a slot                                                           | Rejected at save: `trigger` holds an Action; `steps`, `then` and `else` hold REActions                                                                                                                       | A Service declares them in separate lists, `actions` and `reactions`, each with its own method: `poll` or `run`                                                     | 0005                          |
| Condition types                                                                              | `right` has the type of `left`'s key. Text: `equals`, `not_equals`, `contains`, ignoring case. Numbers: all but `contains`. Yes/no: `equals`, `not_equals`                                                   | "Subject contains invoice" must match "Invoice"; any other pair is rejected at save                                                                                 | 0005                          |
| The condition's `left` is missing at run time                                                | The missing-value rule: the run stops at the condition, neither branch runs                                                                                                                                  | Taking `else` would act on a value nobody saw                                                                                                                       | 0005                          |
| A stored workflow no longer matches the registry (node type removed, new required parameter) | Enabling it runs the save check again and refuses. A run checks its copy first: if it fails, the run fails with code `workflow_outdated` and the workflow is disabled, for the user to edit                  | One failed run, then silence, instead of a failure every poll. Avoided upstream: a shipped node type is never renamed, a new parameter is optional or has a default | 0005                          |
| An optional published key (an email's CC) is referenced                                      | Allowed at save; when absent at run time, the missing-value rule applies                                                                                                                                     | The user decides whether the workflow should depend on it                                                                                                           | 0005                          |
| A reaction fails: stop, continue, or retry                                                   | Stop: the step and the run fail, no later step or branch runs; no retry before ENG-RETRY (Final)                                                                                                             | A later step would often need the failed step's values; a retry could post twice without idempotency                                                                | executor B4 (#108), ENG-RETRY |
| Run states and transitions                                                                   | `waiting`, `running`, then `succeeded` or `failed`, both final; see [Run lifecycle](#run-lifecycle)                                                                                                          | An interrupted run fails instead of resuming, so no step runs twice                                                                                                 | run recording H2 (#119)       |
| Two occurrences of an Action at once: order, concurrency                                     | Each becomes its own run, in the order the Action returned them; runs execute one at a time, oldest first                                                                                                    | Simple to reason about; a slow run waits at most its steps' deadlines ([ADR 0006](../adr/0006-hooks-in-process-polling.md))                                         | hooks B4 (#108), H1 (#114)    |
| Save errors returned: format, first or all                                                   | All at once: `422 WORKFLOW_INVALID`, `fields` maps each faulty place (`steps.0.params.text`) to a code; a body of the wrong shape is `400 VALIDATION_FAILED`, and an unknown field is refused, never dropped | The user fixes a workflow in one pass and the builder (W2) marks each place; a silently dropped field would save a workflow other than the one sent                 | workflow API W1 (#113)        |
| Creating, editing and enabling a workflow                                                    | Created disabled. An edit is checked like a creation and keeps `enabled`; a refused edit changes nothing. Enabling checks again, disabling never does                                                        | Nothing runs before the user switches it on, and a workflow the registry refuses can always be switched off                                                         | workflow API W1 (#113)        |
| Another user's workflow                                                                      | `404 WORKFLOW_NOT_FOUND`, the same answer as for an id that does not exist                                                                                                                                   | The API never confirms that someone else's id exists                                                                                                                | workflow API W1 (#113)        |

## Node types

Each Service is one folder under `server/src/services/` declaring its Actions and REActions against [`server/src/engine/contract/contract.ts`](../../server/src/engine/contract/contract.ts), listed in [`server/src/services/index.ts`](../../server/src/services/index.ts). How to add one: [`HOWTOCONTRIBUTE.md` § 6](../../HOWTOCONTRIBUTE.md#server-add-a-workflow-node-type).

| Kind      | Configuration                        | Published keys              | Checked at save                                                                                                                                    |
| --------- | ------------------------------------ | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| trigger   | `params` declared by its node type   | `outputs` of each event     | type registered and an Action, required params present, param types and choices, constants only, the node's `validate`                             |
| reaction  | `params` declared by its node type   | `outputs` returned by `run` | type registered and a REAction, the same checks, plus each key path: well formed, node exists, runs earlier, declares the key, type fits the param |
| condition | `left`, `operator`, `right` (engine) | none                        | `left` as a key path above; `operator` and `right` fit the type of `left`                                                                          |

"Runs earlier" means the trigger, a step before this one, or an earlier node of the same branch; a node of the other branch never qualifies. Save errors follow the API's error shape (#127): `fields` maps each faulty place to a code the client translates. The check is [`server/src/engine/workflow/check.ts`](../../server/src/engine/workflow/check.ts); the shape (the bounds) is the TypeBox schema's job, so a second condition or a nested one never reaches it.

| Place (`fields` key)                                        | Codes                                                                                                                                    |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `trigger.type`, `steps.<i>.type`, `condition.then.<i>.type` | `unknown_node_type`, `wrong_node_kind` (a REAction as trigger, an Action as a step)                                                      |
| `<node>.id`                                                 | `invalid_node_id` (`trigger`, then `node_<n>`), `duplicate_node_id`                                                                      |
| `<node>.params.<name>`                                      | `param_required`, `unknown_param`, `invalid_param_type`, `invalid_choice`, `invalid_text`, the node's own codes (`out_of_range`…)        |
| `<node>.params.<name>` holding a key path                   | `key_path_unclosed`, `key_path_malformed`, `key_path_in_trigger`, `key_type_mismatch`, `unknown_node`, `node_not_earlier`, `unknown_key` |
| `condition.left`                                            | `unknown_node`, `node_not_earlier`, `unknown_key`                                                                                        |
| `condition.operator`, `condition.right`                     | `operator_not_for_type`, `right_type_mismatch`, `invalid_text`                                                                           |
| `steps`, `condition`                                        | `no_reaction`, `empty_condition`                                                                                                         |
| `name`                                                      | `invalid_text`                                                                                                                           |

`invalid_text` is text PostgreSQL cannot store (a NUL character, a lone surrogate): refused at save, so it never becomes a database error. A node whose type is unknown is not checked further, and a key path to it is not either: the type is the problem to fix first. `condition.right` is a constant: a `{{` in it is plain text, as the engine compares it as it is.

What the engine guarantees a node, and what a node must do:

| Rule                                                                                                                                                                 | Why                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `ctx.fetch` reaches only the Service's `origins`, follows no redirect to another origin, and adds the owner's credentials for an OAuth2 Service                      | A URL from a parameter or a key path can never receive the token             |
| `ctx.webhook` calls the webhook the owner's connection gave, on the Service's `origins`, with no redirect; the node gets neither its URL nor a network error's cause | The URL holds a secret                                                       |
| First poll (`cursor` null): no event, only a cursor marking "now"                                                                                                    | See "First poll of a trigger" above                                          |
| Return every declared output, optional ones excepted, and only those                                                                                                 | Later nodes were accepted at save on that declaration                        |
| Throw when the Service refuses (`!response.ok`) or answers unexpectedly                                                                                              | The step fails visibly instead of passing empty values on                    |
| Encode every parameter put in a URL (`encodeURIComponent`)                                                                                                           | A substituted value must never change the path                               |
| Pass `ctx.idempotencyKey` (`<run id>:<node id>`) when the Service accepts one                                                                                        | A retried or replayed step must not post or create twice                     |
| Keys are flat: `file_name`, not an object `file` with a `name`                                                                                                       | Key paths are one level deep                                                 |
| Never read the database, the environment, the workflow or other nodes                                                                                                | The node gets its parameters and returns values; lint enforces the first two |
| Never log or return a token or a whole response                                                                                                                      | Third-party tokens never reach a client, a log or the repository             |

## Run lifecycle

```mermaid
stateDiagram-v2
    [*] --> waiting: the hook loop records an occurrence
    waiting --> running: the run loop takes it, oldest first
    running --> succeeded: every step of the path taken succeeded
    running --> failed: a step or the condition fails (failure code)
    running --> failed: the server stopped during it (interrupted, at the next start)
    succeeded --> [*]
    failed --> [*]
```

| Rule                                                                                                    | Why                                                                     |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `succeeded` and `failed` are final: the store ignores any later write to a finished run or step         | The history shows what happened, never a late overwrite                 |
| The trigger is the run's first step, already `succeeded`, its outputs the values that started the run   | One place for every node's values, the trigger's included               |
| A step records its status, outputs, error and log lines; never a token or a whole response              | Third-party tokens never reach a client, a log or the repository        |
| A node the run never reached has no step                                                                | The steps say what ran; the run's copy of the workflow says what didn't |
| `GET /workflows/{id}/runs` lists runs newest first, by pages; `GET /runs/{id}` shows one with its steps | 404 for another user's workflow or run, so its existence is not leaked  |

## Failure semantics

| Failure                                                                         | What the user sees (web, mobile)                                                                                       | Recorded                                 | Retried                    |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------- |
| A key path has no value                                                         | Run failed at that node, with the missing key (`missing_value`); at the condition, neither branch runs                 | node, key, time                          | no                         |
| The workflow no longer matches the registry                                     | Run failed with `workflow_outdated`; workflow disabled                                                                 | node, code, time                         | no                         |
| A reaction throws (the Service refuses, an unexpected answer)                   | Run failed at that node, with the node's message (`node_failed`)                                                       | node, message, time                      | no (ENG-RETRY)             |
| A poll or a step takes more than 30 s                                           | For a step: run failed at that node (`node_timeout`). For a poll: nothing; the next poll retries from the same cursor  | node, code, time; a poll: the server log | a poll: at the next period |
| A node returns outputs against its declaration, or text with a NUL character    | Run failed at that node (`invalid_output`): a Service bug; a trigger's event is skipped, the rest of its poll is saved | node, which output, time                 | no                         |
| The server stops during a step, or cannot save it                               | Run failed at the last node started (`interrupted`), never run twice                                                   | node, code, time                         | no (ENG-RETRY)             |
| The owner's account on the node's Service is missing, dead or its token refused | Run failed at that node (`not_connected`): connect the account again. For a poll: nothing; polls resume once connected | node, code, time; a poll: the server log | a poll: at the next period |
