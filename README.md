# Area-Flow

[![CI](https://github.com/Nexlein/Area-Flow/actions/workflows/ci.yml/badge.svg)](https://github.com/Nexlein/Area-Flow/actions/workflows/ci.yml)
[![Epitech Mirror](https://github.com/Nexlein/Area-Flow/actions/workflows/mirror.yml/badge.svg)](https://github.com/Nexlein/Area-Flow/actions/workflows/mirror.yml)

> Development, pull requests and CI live on [Nexlein/Area-Flow](https://github.com/Nexlein/Area-Flow) (badges above). The Epitech repository mirrors its `main` branch after each release. GitHub Actions cannot run there: our workflow runs show as skipped (GitHub manages the "Dependabot Updates" runs).

Epitech Tek3 AREA project: an automation platform inspired by IFTTT and Zapier. Users connect their accounts on third-party Services; an Action detected in one Service triggers REActions in others.

**Status:** Milestone 1 (Plan), stack accepted ([ADRs 0001 to 0004](docs/adr/README.md)): [`docs/plan/`](docs/plan/README.md).

```mermaid
flowchart LR
  E([Event in a Service<br/>e.g. a new mail]) --> H[Hook<br/>detects it] --> W[Workflow engine] --> R1[REAction] --> C{condition}
  C -->|branch 1| R2[REAction]
  C -->|branch 2| R3[REAction]
  B[Web client<br/>builds workflows] -.-> W
  M[Android client<br/>monitors runs] -.-> W
```

## Glossary

| Term     | Meaning                                                                        |
| -------- | ------------------------------------------------------------------------------ |
| Service  | A third-party platform the user subscribes to (often through OAuth2)           |
| Action   | An event in a Service that the product detects                                 |
| REAction | A task the product performs in a Service                                       |
| Hook     | What detects an Action and starts the workflows, with no client open           |
| AREA     | The smallest workflow: one Action, one REAction                                |
| Workflow | A trigger, a chain of reactions, at most one condition with two branches       |
| Key path | A reference to a value an earlier node published, e.g. `{{ trigger.subject }}` |
| Builder  | The web screen where workflows are assembled                                   |

## Setup

Needs Docker Compose v2. From the repository root:

Once: copy `.env.example` to `.env` and generate your token key, with the two commands of [`HOWTOCONTRIBUTE.md` § 1](HOWTOCONTRIBUTE.md#1-setup). Then:

```bash
docker compose up --build
```

It starts the server, PostgreSQL and Mailpit (catches outgoing mail); without `.env` or the key, Compose refuses and names what is missing.

| Endpoint or artifact             | Where                 |
| -------------------------------- | --------------------- |
| Server API                       | http://localhost:8080 |
| Mail inbox (Mailpit)             | http://localhost:8025 |
| OpenAPI description and UI       | TBD                   |
| Service catalogue (`about.json`) | TBD                   |
| Web client                       | TBD                   |
| Android APK                      | TBD                   |

## Operation

1. **Create an account:** on the web client, register with an email and a password, open the confirmation link from the email (with Compose, in Mailpit at http://localhost:8025), press "Confirm my email", then log in.
2. Subscribe to a Service, build a workflow, follow its runs: TBD.

## Public API

An OpenAPI description with a browsable interface, served by the server (URL TBD), covering every endpoint the clients call, errors included; a test checks it against the code.

## Services, Actions and REActions

| Service | Auth   | Actions              | REActions                                     |
| ------- | ------ | -------------------- | --------------------------------------------- |
| Timer   | none   | `timer.every`        |                                               |
| GitHub  | OAuth2 | `github.new_issue`   | `github.create_issue`, `github.comment_issue` |
| Discord | OAuth2 | `discord.new_server` | `discord.send_message`, `discord.send_embed`  |

| Count (on the less complete client) | Now | Minimum (M = 4) |
| ----------------------------------- | --- | --------------- |
| Services S                          | 0   | 5               |
| … of which via OAuth2               | 0   | 3               |
| Actions + REActions                 | 0   | 10              |

The server and the web client offer the Services above; the counts stay at 0 until the Android client does.

Feature difficulty D: [`docs/plan/features-selection.md`](docs/plan/features-selection.md).

## More

| Folder or file                             | What                                                           |
| ------------------------------------------ | -------------------------------------------------------------- |
| [`HOWTOCONTRIBUTE.md`](HOWTOCONTRIBUTE.md) | Setup for developers, git flow, extending the product          |
| [`docs/`](docs/README.md)                  | Subject, plan, architecture, ADRs, features, security, defense |
| `.github/`, `.husky/`, `scripts/`          | CI and mirror, git hooks, repo tooling (TypeScript)            |
| `.claude/`, `CLAUDE.md`                    | Agent settings, formatting hook, generated code map            |

Team: Nexlein, Saitamadupauvre, TeddyBertrand, Quinceyyyy.
