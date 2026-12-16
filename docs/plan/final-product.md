# Final product: what we build

**Status:** Proposed on 2026-12-16, team to confirm. The scope after the MVP, from the [subject's Final](../subject/SUBJECT.md#3-final) and our [feature selection](features-selection.md). Owners, estimates and due dates go in the issues ([task breakdown](task-breakdown.md)); the date is in its [timeline](task-breakdown.md#timeline).

## The product

A user creates an account on the web or on Android, connects their Services, builds a workflow on the web (a trigger, reactions, one condition), and the server runs it with no client open. Both clients switch workflows on and off and show what they did.

## Where we start

| Part       | In place                                                                                      | Missing for the Final                                            |
| ---------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Accounts   | Register, confirm by email, log in, request limits                                            | OIDC login, identity linking                                     |
| Server     | Workflow API, engine, polling hooks, run history API, OAuth2 connection, encrypted tokens     | Retries, health report                                           |
| Services   | Timer (1 Action), GitHub and Discord (1 Action, 1 REAction each)                              | The [quantities](#services)                                      |
| Web client | Accounts, Services, builder screens, workflow list with on/off switch, run history; EN and FR | **The builder does not save to the server yet**; edit and delete |
| Android    | A placeholder screen                                                                          | Everything                                                       |
| Compose    | Server, PostgreSQL, Mailpit                                                                   | Web client, APK                                                  |
| CI         | Lint, tests and build on every pull request                                                   | Deployment without manual steps                                  |

## Fix first

Left from the MVP; the rest builds on it.

| Item                        | Done when                                                                                                                                           |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Builder saves to the server | [`workflowsApi.ts`](../../client/src/web/screens/workflowsApi.ts) calls `POST /workflows`; a workflow built on the web appears in the list and runs |
| Web client in Compose       | `docker compose up --build` serves it, and the README gives its address                                                                             |
| End-to-end Compose test     | Automated: trigger, two reactions, one condition ([#121](https://github.com/Nexlein/Area-Flow/issues/121))                                          |

## Services

Minimum with four members: 5 Services, 3 of them OAuth2, and 10 Actions + REActions, counted on the less complete client. The subject gives each Service at least an Action and a REAction.

| Service         | Auth   | Actions                   | REActions                | Use case                                        | State    |
| --------------- | ------ | ------------------------- | ------------------------ | ----------------------------------------------- | -------- |
| GitHub          | OAuth2 | `github.new_issue`        | `github.create_issue`    | Be told of a new issue, open recurring ones     | Built    |
| Gmail           | OAuth2 | `gmail.new_email`         | `gmail.send_email`       | Act on an invoice or an alert received          | Proposed |
| Google Calendar | OAuth2 | `calendar.event_starting` | `calendar.create_event`  | Reminder before a meeting, plan from an issue   | Proposed |
| Discord         | OAuth2 | `discord.new_server`      | `discord.send_message`   | Team notifications                              | Built    |
| ntfy            | None   | `ntfy.new_message`        | `ntfy.send_notification` | Push to a phone, start a workflow from a script | Proposed |
| Timer           | None   | `timer.every`             | —                        | Scheduled workflows                             | Built    |

| Count               | With this table | Minimum |
| ------------------- | --------------- | ------- |
| Services, Timer out | 5               | 5       |
| … of which OAuth2   | 4               | 3       |
| Actions + REActions | 11              | 10      |

Timer has no REAction, so the table reaches the minimum without counting it.

To check before picking a provider: what review it asks for the scopes we need, how long its tokens live for an unreviewed app, and its rate limits against one poll a minute.

## Accounts

| Item                               | Done when                                                                                                 |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------- |
| OIDC login (Google proposed)       | Works on web and Android, next to email and password                                                      |
| Identity linking                   | First login, email already used and unlinking are decided and written in [auth](../architecture/auth.md)  |
| Confirmation asks for the password | The owner of an email proves which registration is theirs ([why](../architecture/auth.md#local-accounts)) |

## Web client

| Item                      | Done when                                                         |
| ------------------------- | ----------------------------------------------------------------- |
| Edit and delete workflows | An existing workflow opens in the builder; deleting asks first    |
| Responsive and consistent | Every screen of the main flow works on a narrow and a wide window |
| Run history               | A failed run says which node failed and why, in both languages    |

## Android client

No workflow building on mobile.

| Item           | Done when                                                                      |
| -------------- | ------------------------------------------------------------------------------ |
| Server address | The user sets it in the app                                                    |
| Accounts       | Register, log in with email and password or OIDC, log out                      |
| Services       | Catalogue from `about.json`, connect and disconnect, with its own redirect URI |
| Workflows      | List, enable, disable                                                          |
| Runs           | History and the detail of a run                                                |
| Delivery       | Compose produces an installable APK                                            |

## Selected features

Every criterion must be observable, or the feature counts for nothing. Criterion by criterion: [`../features/`](../features/README.md).

| Feature     | D   | Left to build                                                                                    |
| ----------- | --- | ------------------------------------------------------------------------------------------------ |
| ENG-ADR     | 1   | Accept the proposed ADRs; each member can argue a rejected option                                |
| ENG-EXT     | 2   | Rehearse adding a node type from `HOWTOCONTRIBUTE.md`                                            |
| ENG-RETRY   | 2   | Bounded retries with delays, idempotency, dead-letter store with replay, settings                |
| SEC-AUTH    | 2   | Login callback allow list, same protections on Android, log of limited attempts, attack evidence |
| SEC-CRYPTO  | 2   | Key rotation; check the logs of a full run                                                       |
| SEC-DEPS    | 1   | Blocking severity threshold, reachable report, both clients covered                              |
| SYS-HEALTH  | 1   | Database, providers and hook runner reported separately, within one second                       |
| SYS-SECRETS | 1   | Keep it true: each new OAuth2 app goes in `.env.example`                                         |

Total D = 12, for a minimum of 8.

## Quality and hand-over

| Item          | Done when                                                                               |
| ------------- | --------------------------------------------------------------------------------------- |
| Accessibility | WCAG AA on both clients, [audit report](../accessibility/audit.md) complete             |
| Languages     | Both clients in English and French, from registration to creating an AREA               |
| OpenAPI       | Covers every endpoint the clients call, errors included                                 |
| Deployment    | Automation deploys the product with no manual step; the target is not chosen            |
| Documents     | `README.md`, `HOWTOCONTRIBUTE.md`, architecture pages, ADRs, SEC notes up to date       |
| Post-mortem   | [Written](../postmortem.md)                                                             |
| Defense       | Slides, live demo of the workflow below, fallback recordings ([defense](../defense.md)) |

## Demo workflow

At least four reaction nodes are required.

```mermaid
flowchart LR
  T([GitHub: new issue]) --> R1[Discord: send message] --> R2[Calendar: create event] --> C{title contains bug}
  C -->|yes| R3[Gmail: send email] --> R4[ntfy: notify]
  C -->|no| R5[GitHub: create issue<br/>in a triage repository]
```

The `no` branch creates the issue in another repository: in the watched one, it would start the workflow again.

## Not planned

| Item                            | Why                                                                       |
| ------------------------------- | ------------------------------------------------------------------------- |
| iOS client                      | A bonus in the subject                                                    |
| Webhooks                        | Polling is enough ([ADR 0006](../adr/0006-hooks-in-process-polling.md))   |
| The other 16 catalogue features | [Considered, not selected](features-selection.md#considered-not-selected) |
| Password reset                  | Asked by neither the subject nor a selected feature                       |

## Decisions the team still has to take

| Decision                                                                             | Blocks                  |
| ------------------------------------------------------------------------------------ | ----------------------- |
| The new Services                                                                     | The quantities          |
| OIDC provider and identity linking rules                                             | Accounts, Android login |
| Where the product is deployed                                                        | Deployment              |
| How long runs are kept ([retention](../architecture/persistence-model.md#retention)) | Run history             |
| Owners of the selected features                                                      | Issues                  |
