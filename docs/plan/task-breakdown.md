# Task breakdown

One GitHub issue per task ([Nexlein/Area-Flow](https://github.com/Nexlein/Area-Flow/issues), "Task" template): user story, goal, "Done when", owner, due date, estimate, dependencies as "blocked by". Each issue gets a GitHub milestone (Plan, then one per MVP phase below; the Final ones are created after the MVP), a functional title and the labels below. This file is the overview; the issues hold the detail.

## Timeline

The only place for the dates. Start assumed on 2026-11-23 (subject download): confirm on the intranet.

```mermaid
gantt
  dateFormat YYYY-MM-DD
  axisFormat %d/%m
  section Milestones
  Plan  :milestone, m1, 2026-11-30, 0d
  MVP   :milestone, m2, 2026-12-16, 0d
  section Plan
  Plan deliverables :p, 2026-11-23, 2026-11-30
  section MVP phases
  1 Architecture :p1, 2026-12-07, 3d
  2 Slices       :p2, 2026-12-10, 5d
  3 Release      :p3, 2026-12-15, 2d
  section Final
  Final features and docs :f, 2026-12-17, 21d
```

Final date: to set (the bar above is a placeholder).

Each phase is a GitHub milestone, `MVP 1 · Architecture` to `MVP 3 · Release`, due on its last day.

| Phase           | Dates     | Done means                                                                                                      |
| --------------- | --------- | --------------------------------------------------------------------------------------------------------------- |
| 1. Architecture | 07–09 Dec | Server and client skeletons every slice codes into; the front and back guides of `HOWTOCONTRIBUTE.md` written   |
| 2. Slices       | 10–14 Dec | Each slice works from its web screen to the database, tested, OpenAPI and architecture doc updated              |
| 3. Release      | 15–16 Dec | First workflow runs end to end in Compose; plan updated; release PR `dev` → `main`; demo rehearsed and recorded |

## How the team works

Two phases, so four people code in parallel without waiting on each other.

| Phase        | Who does what                                                                                                                                                      | Why                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Architecture | Two people per side: TeddyBertrand and Nexlein on the client, Quinceyyyy and Saitamadupauvre on the server. Each writes the guide for the part they built          | The shared shapes (schema, conventions, node interface, app shell) are set once, by the people who own them            |
| Slices       | One full-stack slice per person: its endpoints, its screens, its tests, its architecture doc. Each follows the guides; the architects review the PRs on their side | A slice is a vertical feature a user can see; nobody waits on another layer, and each member defends one whole feature |

```mermaid
flowchart LR
  subgraph A[MVP 1 · Architecture]
    direction TB
    subgraph Front[Client]
      F1[F1 app shell, API client<br/>TeddyBertrand]
      F2[F2 components, i18n, a11y<br/>Nexlein]
    end
    subgraph Back[Server]
      B1[B1 database layer<br/>Quinceyyyy] --> B2[B2 server conventions, OpenAPI<br/>Quinceyyyy]
      B3[B3 node interface, engine ADR<br/>Saitamadupauvre] --> B4[B4 executor, hook runner<br/>Saitamadupauvre]
    end
  end
  subgraph S[MVP 2 · Slices]
    SA[Accounts<br/>Quinceyyyy]
    SB[Services<br/>Nexlein]
    SC[Workflows<br/>TeddyBertrand]
    SD[Runs and hooks<br/>Saitamadupauvre]
  end
  A --> S --> R[MVP 3 · Release]
```

Scope of the MVP: only what the [subject's MVP](../subject/SUBJECT.md#2-mvp) asks for. Local login and the web client; OIDC login, the mobile screens, the remaining Services and the features not started at the MVP go to the Final (no issues yet, [backlog](#final-backlog)).

## Labels

Labels carry no prefix: the color tells the family. Issue titles are functional and concise (e.g. "Workflow builder on the web"); the pull request that closes an issue uses a Conventional Commits title.

| Family (color)      | Labels                                                                                                                                                                                                       | Rule                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Functional (orange) | `front`, `back`, `mobile`, `Sys-admin`, `Security`, `AI`, `Architecture`                                                                                                                                     | One or more: the parts of the product the task touches         |
| Slice (purple)      | `architecture`, `accounts`, `services`, `workflows`, `runs`, `release`, `docs`, `tooling`                                                                                                                    | Exactly one: the phase-1 work or the slice the task belongs to |
| Size (light blue)   | `S` ≤ 4 h · `M` 4.5–7 h · `L` 7.5–10 h (AI-assisted, review not included)                                                                                                                                    | Exactly one; a task over 10 h is split                         |
| Feature (by domain) | One per selected feature, e.g. `SEC-CRYPTO`: blue ENG, green SYS, red SEC                                                                                                                                    | On every issue that delivers part of that feature              |
| Flags               | `critical-path` (zero float: if it slips, the MVP slips) · `contract` (changes a shared shape: schema, interface, OpenAPI) · `slip-first` (first to move to the Final when behind) · `bug` · `accessibility` | Zero or more                                                   |

```mermaid
flowchart LR
  I([Issue]) --> MS[Milestone: its MVP phase]
  I --> FN[Functional: front, back, ...]
  I --> SL[Slice: one]
  I --> SZ[Size: S, M or L]
  I -.-> FT[Feature: the selected features it delivers]
  I -.-> FL[Flags: critical-path, contract, slip-first]
```

## MVP roadmap

20 tasks, each one deliverable a reviewer checks as a whole. Slice owners are a proposal: the team confirms them. Hours are AI-assisted estimates, review not included. Each ID links to its GitHub issue.

### Capacity

| Item                                | Hours                        |
| ----------------------------------- | ---------------------------- |
| Tasks below                         | ≈ 114                        |
| Code review, 1 h per person per day | ≈ 32                         |
| **Total**                           | **≈ 146**                    |
| Capacity at 6 h per person per day  | ≈ 192: ≈ 46 h of slack (24%) |

The previous roadmap (48 tasks, ≈ 306 h, 14 features) held only at 8 h per person per day: [why it changed](README.md#changes-since-the-plan).

### Critical path

The longest chain of dependent tasks ends at the first end-to-end run (R1). The OAuth2 chain also depends on a third party, so it is the most at risk.

```mermaid
flowchart LR
  B1[B1 database layer] --> B2[B2 server conventions] --> S1[S1 OAuth2 connection] --> S2[S2 first OAuth2 Service] --> R1([R1 first end-to-end run])
  B3[B3 node interface] -.-> B4[B4 executor, hook runner] -.-> H1[H1 event detection] -.-> H2[H2 run recording] -.-> R1
  B2 -.-> W1[W1 workflow API] -.-> W2[W2 builder] -.-> R1
  classDef critical stroke:#d73a4a,stroke-width:3px
  class B1,B2,S1,S2,R1 critical
```

### Rules for every task

- An endpoint the clients call changes with its OpenAPI description, errors included, in the same PR.
- A screen ships in both languages and passes the automated accessibility check.
- Tests cover the success path and at least one failure path.
- A slice updates its page in [`../architecture/`](../architecture/README.md): that is the MVP's "first technical documentation".
- A new dependency is proposed in its issue and agreed before it is added.

### Phase 1: architecture (07–09 Dec, ≈ 40 h)

| ID   | Task                                                                                                                                                                                                                           | Slice        | Owner           | h   | Blocked by | Feature          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ | --------------- | --- | ---------- | ---------------- |
| [B1] | Database layer and MVP schema: Prisma, tables for users, subscriptions, workflows, runs, hook state; migrations at Compose start; test database helper                                                                         | architecture | Quinceyyyy      | 6   | —          |                  |
| [B2] | Server conventions: one folder per domain (routes, service, repository), one error format, OpenAPI from route schemas served at `/docs`, contract test, auth guard; guide "Back: add an endpoint"                              | architecture | Quinceyyyy      | 7   | B1         |                  |
| [B3] | Node type interface (parameters, published keys, validate, execute), registry at startup, workflow format, key path syntax; engine ADR as Proposed                                                                             | architecture | Saitamadupauvre | 6   | —          | ENG-EXT, ENG-ADR |
| [B4] | Executor (chain and one condition), key path substitution that replaces data only, in-process hook runner, tests with test-only nodes; hooks ADR (detection, scheduling) as Proposed; guide "Server: add a workflow node type" | architecture | Saitamadupauvre | 7   | B3         | ENG-EXT          |
| [F1] | Web app shell: routing, layout, session state, protected routes, API client typed from the OpenAPI, loading and error pattern; guide "Front: add a screen"                                                                     | architecture | TeddyBertrand   | 7   | B2 (draft) |                  |
| [F2] | UI components (button, field, form, alert, toggle, page), two languages with a key convention, accessibility lint and automated check in tests; guide "Front: components, texts, accessibility"                                | architecture | Nexlein         | 7   | —          |                  |

F1 starts on a hand-written draft of the OpenAPI and switches to the generated one when B2 lands.

### Phase 2: slices (10–14 Dec, ≈ 62 h)

| Slice          | ID   | Task                                                                                                | Owner           | h   | Blocked by | Feature     |
| -------------- | ---- | --------------------------------------------------------------------------------------------------- | --------------- | --- | ---------- | ----------- |
| Accounts       | [A1] | Registration, email confirmation (Mailpit) and login, server side                                   | Quinceyyyy      | 6   | B2         |             |
|                | [A2] | Registration, confirmation and login screens                                                        | Quinceyyyy      | 4   | A1, F1, F2 |             |
| Services       | [S1] | Connecting a Service account with OAuth2: state, callback, tokens encrypted at rest, disconnect     | Nexlein         | 9   | B2, B3     | SEC-CRYPTO  |
|                | [S2] | First OAuth2 Service (the team picks it): one Action, one REAction, listed in `about.json`          | Nexlein         | 6   | S1, B4     | ENG-EXT     |
|                | [S3] | Services page: catalogue from `about.json`, connect and disconnect                                  | Nexlein         | 4   | S1, F1, F2 |             |
| Workflows      | [W1] | Workflow management API: create, edit, delete, enable, disable; validation at save                  | TeddyBertrand   | 6   | B2, B3     |             |
|                | [W2] | Workflow builder: trigger, reactions, one condition with two branches, key paths, save errors shown | TeddyBertrand   | 9   | W1, F1, F2 |             |
| Runs and hooks | [H1] | Event detection without duplicates; Timer Service (no account needed)                               | Saitamadupauvre | 6   | B1, B4     | ENG-EXT     |
|                | [H2] | Run recording and run history API                                                                   | Saitamadupauvre | 5   | H1         |             |
|                | [H3] | Workflow list with on/off switch and run history screen                                             | Saitamadupauvre | 4   | H2, W1, F1 |             |
| Cross-cutting  | [A3] | Complete `.env.example`; no secret in any log of a full run                                         | TeddyBertrand   | 3   | B2         | SYS-SECRETS |

### Phase 3: release (15–16 Dec, ≈ 12 h)

| ID   | Task                                                                                                                                                         | Slice   | Owner         | h   | Blocked by |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ------------- | --- | ---------- |
| [R1] | **First workflow end to end** in Compose: Timer trigger, two reactions, one condition; Compose test; fallback recording                                      | release | Quinceyyyy    | 6   | S2, W2, H2 |
| [R2] | Plan update and analysis of what changed ([`README.md`](README.md#changes-since-the-plan)); feature progress rows in [`../features/`](../features/README.md) | docs    | TeddyBertrand | 3   | R1         |
| [R3] | Release PR `dev` → `main`; demo rehearsal                                                                                                                    | release | Nexlein       | 3   | R1, R2     |

### Open decisions blocking tasks

| Decision                                                                      | Blocks     | Where it is recorded                                 |
| ----------------------------------------------------------------------------- | ---------- | ---------------------------------------------------- |
| The first OAuth2 Service, and whether it calls user-typed URLs (SEC-SSRF)     | S1, S2, R1 | [`features-selection.md`](features-selection.md)     |
| Session mechanism for the web client (cookie or bearer token)                 | B2, F1     | [`../architecture/auth.md`](../architecture/auth.md) |
| Workflow engine and hooks: format, detection, scheduling                      | B3, B4     | ADR 0005 (B3); the hooks ADR (B4)                    |
| New dependencies: OpenAPI plugin, client generator, i18n, accessibility tools | B2, F1, F2 | Their issue                                          |
| Feature selection reduced from D = 27 to D = 12                               | R2         | [`features-selection.md`](features-selection.md)     |

## Final backlog

Not planned as issues yet: they are created after the MVP, from the subject's Final requirements. Full scope, proposed: [`final-product.md`](final-product.md).

| Area     | What remains                                                                                       |
| -------- | -------------------------------------------------------------------------------------------------- |
| Accounts | OIDC login, identity linking                                                                       |
| Mobile   | Server address, login, workflow list with on/off switch, run history, APK in Compose               |
| Services | Four more Services (≥ 5, ≥ 3 via OAuth2), A + R ≥ 10, a workflow with four reaction nodes          |
| Features | The selected features not finished at the MVP ([selection](features-selection.md))                 |
| Docs     | README, HOWTOCONTRIBUTE rehearsed by adding a node type, accessibility audit, post-mortem, defense |

## Balance

Checked at each milestone: work spread fairly (subject).

| Member          | Planned            | Estimate | Delivered at the MVP (2026-12-15)       | Outside the roadmap                                                                                                                                                                                 |
| --------------- | ------------------ | -------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nexlein         | F2, S1, S2, S3, R3 | 29 h     | F2, S1, S2, S3, R2, R3 (rehearsal left) | Request limits ([#163](https://github.com/Nexlein/Area-Flow/pull/163))                                                                                                                              |
| Saitamadupauvre | B3, B4, H1, H2, H3 | 28 h     | B3, B4, H1, H2, H3, W1                  | Run loop fix ([#161](https://github.com/Nexlein/Area-Flow/pull/161))                                                                                                                                |
| TeddyBertrand   | F1, W1, W2, A3, R2 | 28 h     | F1, W2                                  | Capacitor 9 ([#145](https://github.com/Nexlein/Area-Flow/pull/145)), icons ([#156](https://github.com/Nexlein/Area-Flow/pull/156)), layouts ([#157](https://github.com/Nexlein/Area-Flow/pull/157)) |
| Quinceyyyy      | B1, B2, A1, A2, R1 | 29 h     | B1, B2, A1, A2, A3                      | —                                                                                                                                                                                                   |

Delivered in full: 18 of 20 tasks; R3 has its release done and its rehearsal left; R1 is open ([changes](README.md#changes-since-the-plan)). The phase tables above keep the plan as made; who delivered what is here. Hours spent were not recorded, so only the estimates compare.

[B1]: https://github.com/Nexlein/Area-Flow/issues/104
[B3]: https://github.com/Nexlein/Area-Flow/issues/105
[F2]: https://github.com/Nexlein/Area-Flow/issues/106
[B2]: https://github.com/Nexlein/Area-Flow/issues/107
[B4]: https://github.com/Nexlein/Area-Flow/issues/108
[F1]: https://github.com/Nexlein/Area-Flow/issues/109
[A1]: https://github.com/Nexlein/Area-Flow/issues/110
[A3]: https://github.com/Nexlein/Area-Flow/issues/111
[S1]: https://github.com/Nexlein/Area-Flow/issues/112
[W1]: https://github.com/Nexlein/Area-Flow/issues/113
[H1]: https://github.com/Nexlein/Area-Flow/issues/114
[A2]: https://github.com/Nexlein/Area-Flow/issues/115
[S2]: https://github.com/Nexlein/Area-Flow/issues/116
[S3]: https://github.com/Nexlein/Area-Flow/issues/125
[W2]: https://github.com/Nexlein/Area-Flow/issues/118
[H2]: https://github.com/Nexlein/Area-Flow/issues/119
[H3]: https://github.com/Nexlein/Area-Flow/issues/120
[R1]: https://github.com/Nexlein/Area-Flow/issues/121
[R2]: https://github.com/Nexlein/Area-Flow/issues/122
[R3]: https://github.com/Nexlein/Area-Flow/issues/123
