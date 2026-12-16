# Area-Flow

[![CI](https://github.com/Nexlein/Area-Flow/actions/workflows/ci.yml/badge.svg)](https://github.com/Nexlein/Area-Flow/actions/workflows/ci.yml)
[![Epitech Mirror](https://github.com/Nexlein/Area-Flow/actions/workflows/mirror.yml/badge.svg)](https://github.com/Nexlein/Area-Flow/actions/workflows/mirror.yml)

> Development, pull requests and CI live on [Nexlein/Area-Flow](https://github.com/Nexlein/Area-Flow) (badges above). The Epitech repository mirrors its `main` branch after each release. GitHub Actions cannot run there: our workflow runs show as skipped (GitHub manages the "Dependabot Updates" runs).

Epitech Tek3 AREA project: an automation platform inspired by IFTTT and Zapier. Users connect their accounts on third-party Services; an Action detected in one Service triggers REActions in others.

**Status:** Milestone 2 (MVP): the server and the web client run workflows with three Services; the Android client is a placeholder screen. Stack accepted ([ADRs 0001 to 0004](docs/adr/README.md)); what comes next: [`docs/plan/final-product.md`](docs/plan/final-product.md).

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

Needs Docker Compose v2, and Node.js 26 for the web client. From the repository root:

Once: copy `.env.example` to `.env`, generate your token key and register the GitHub and Discord apps ([`HOWTOCONTRIBUTE.md` § 1](HOWTOCONTRIBUTE.md#1-setup)). Then:

```bash
docker compose up --build
```

It starts the server, PostgreSQL and Mailpit (catches outgoing mail); without `.env` or the key, Compose refuses and names what is missing, and the server stops while an app's ID or secret is empty.

The web client is not in Compose yet; start it apart:

```bash
npm install && npm run dev -w client
```

| Endpoint or artifact              | Where                                             |
| --------------------------------- | ------------------------------------------------- |
| Server API                        | http://localhost:8080                             |
| Mail inbox (Mailpit)              | http://localhost:8025                             |
| OpenAPI UI (JSON at `/docs/json`) | http://localhost:8080/docs                        |
| Service catalogue (`about.json`)  | http://localhost:8080/about.json                  |
| Web client                        | http://localhost:5173                             |
| Android APK (placeholder screen)  | `npm run apk -w client`, then `client/build/apk/` |

## Operation

1. **Create an account:** on the web client, register with an email and a password, open the confirmation link from the email (with Compose, in Mailpit at http://localhost:8025), press "Confirm my email", then log in.
2. **Connect a Service:** on `/services`, connect GitHub or Discord and accept on the provider's page. Timer needs no account.
3. **Build a workflow:** on `/workflows/new`, pick the trigger and the reactions, then save.
4. **Turn it on:** a saved workflow is off; switch it on in the list at `/workflows`. Triggers are checked every 60 s, and the first check fires nothing.
5. **Follow its runs:** open a workflow's runs from the list.

## Public API

An OpenAPI description, browsable at `/docs` on the server and committed as [`server/openapi.json`](server/openapi.json), covering every endpoint the clients call, errors included; a test checks it against the code.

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
