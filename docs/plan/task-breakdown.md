# Task breakdown

One GitHub issue per task ([Nexlein/Area-Flow](https://github.com/Nexlein/Area-Flow/issues), "Task" template): goal, "Done when", owner, due date, estimate, dependencies as "blocked by". Each issue gets a GitHub milestone (Plan, then one per MVP phase below; the Final ones are created after the MVP), a user story, a functional title and the labels below. This file is the overview; the issues hold the detail.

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
  1 Contracts       :p1, 2026-12-07, 2d
  2 Build           :p2, 2026-12-09, 3d
  3 Integrate       :p3, 2026-12-12, 3d
  4 Proof           :p4, 2026-12-15, 1d
  5 Release         :p5, 2026-12-16, 1d
  section Final
  Final features and docs :f, 2026-12-16, 21d
```

Final date: to set (the bar above is a placeholder).

Each phase is a GitHub milestone, `MVP 1 · Contracts` to `MVP 5 · Release`, due on its last day.

| Phase        | Dates     | Done means                                                                                    |
| ------------ | --------- | --------------------------------------------------------------------------------------------- |
| 1. Contracts | 07–08 Dec | Stack accepted; scaffolds, CI, schema, node interface, OpenAPI and job queue fixed            |
| 2. Build     | 09–11 Dec | Auth, engine, OAuth2, Services, builder and feature back ends built separately                |
| 3. Integrate | 12–14 Dec | First end-to-end run on 12 Dec; mobile, Compose and the common base complete; feature screens |
| 4. Proof     | 15 Dec    | Evidence, demos and docs for every selected feature; **code freeze at 18:00**                 |
| 5. Release   | 16 Dec    | Release PR `dev` → `main`, plan update, demo rehearsal and fallback recording                 |

## Epics

| Epic                | Covers                                                                        | Owner | Issue |
| ------------------- | ----------------------------------------------------------------------------- | ----- | ----- |
| Plan                | Technology selections, features, architecture questions, management           |       |       |
| Tooling and CI      | CI (lint, tests, build), Docker Compose stack, automated deployment           |       |       |
| Server core         | HTTP API and OpenAPI, accounts, local and OIDC login                          |       |       |
| Workflow engine     | Model, validation at save, key paths, execution, failure semantics            |       |       |
| Services and hooks  | OAuth2 subscriptions, Actions, REActions, hooks, `about.json`                 |       |       |
| Web client          | Login, subscriptions, builder, runs, i18n, WCAG AA                            |       |       |
| Mobile client       | Server address, login, workflows on/off, runs, i18n, WCAG AA, APK             |       |       |
| Additional features | The 14 selected features ([selection](features-selection.md)), one label each |       |       |
| Docs and defense    | README, HOWTOCONTRIBUTE, architecture, audit, post-mortem, demo               |       |       |

```mermaid
flowchart LR
  P[Plan] --> T[Tooling and CI] --> S[Server core] --> E[Workflow engine] --> H[Services and hooks]
  S -. OpenAPI contract .-> W[Web client] & M[Mobile client]
  H --> F[Additional features] --> D[Docs and defense]
  W & M --> D
```

## Labels

Labels carry no prefix: the color tells the family. Issue titles are functional and concise (e.g. "Workflow builder on the web"); the pull request that closes an issue uses a Conventional Commits title.

| Family (color)      | Labels                                                                                                                                                                                                       | Rule                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Functional (orange) | `front`, `back`, `mobile`, `Sys-admin`, `Security`, `AI`, `Architecture`                                                                                                                                     | One or more: the parts of the product the task touches      |
| Epic (purple)       | `plan`, `tooling`, `server-core`, `engine`, `services`, `web`, `features`, `docs` (the mobile epic is the `mobile` label)                                                                                    | Exactly one, from the epics above                           |
| Size (light blue)   | `S` ≤ 4 h · `M` 4.5–7 h · `L` 7.5–10 h (AI-assisted, review not included)                                                                                                                                    | Exactly one; a task over 10 h is split                      |
| Feature (by domain) | One per selected feature, e.g. `ENG-RETRY`: blue ENG, green SYS, red SEC                                                                                                                                     | On every issue that delivers part of that feature, any epic |
| Flags               | `critical-path` (zero float: if it slips, the MVP slips) · `contract` (changes a shared shape: schema, interface, OpenAPI) · `slip-first` (first to move to the Final when behind) · `bug` · `accessibility` | Zero or more                                                |

```mermaid
flowchart LR
  I([Issue]) --> MS[Milestone: its MVP phase]
  I --> FN[Functional: front, back, mobile, Sys-admin, Security, AI, Architecture]
  I --> EP[Epic: one]
  I --> SZ[Size: S, M or L]
  I -.-> FT[Feature: the selected features it delivers]
  I -.-> FL[Flags: critical-path, contract, slip-first]
```

## MVP roadmap

48 tasks, each one deliverable a reviewer checks as a whole, with predecessors. Feature work that touches the same code as a common base task is part of that task and carries that feature's label. Owners: to assign by the team. Hours are AI-assisted estimates: ×0.5 for boilerplate, ×0.7 for core logic, ×0.8–1 for external systems and devices.

### Capacity

| Item                                | Hours                     |
| ----------------------------------- | ------------------------- |
| Common base                         | ≈ 150                     |
| Selected features                   | ≈ 120                     |
| Code review, 1 h per person per day | ≈ 36                      |
| **Total**                           | **≈ 306**                 |
| Capacity at 6 h per person per day  | 240: 66 h short           |
| Capacity at 8 h per person per day  | 320: ≈ 14 h of slack (5%) |

```mermaid
xychart-beta
  title "MVP work against team capacity (hours)"
  x-axis ["Work needed", "Capacity at 6 h/day", "Capacity at 8 h/day"]
  y-axis "Hours" 0 --> 350
  bar [306, 240, 320]
```

The plan holds only at about 8 h per person per day, weekend included. Phases 1 and 2 hold more work than their days (≈ 68 h and ≈ 109 h against ≈ 56 h and ≈ 84 h at 7 h of tasks per person per day) and borrow from phases 3 and 4. If behind, the `slip-first` tasks move to the start of the Final: the architecture they depend on is already in place.

### Critical path

The longest chain of dependent tasks: a delay on a thick-bordered task delays the first end-to-end run (S6, 12 Dec), then the MVP. Dashed arrows are the chains that join it; the OAuth2 chain depends on third parties, so it is the next most at risk.

```mermaid
flowchart LR
  G1[G1 stack accepted] --> T1[T1 server scaffold] --> E1[E1 node interface and format] --> E3[E3 substitution and conditions] --> E5[E5 executor in the worker] --> E6[E6 run recording] --> S2[S2 hooks] --> S6([S6 first end-to-end run])
  T1 -.-> F3[F3 job queue and worker] -.-> E5
  E1 -.-> E2[E2 validation at save] -.-> E4[E4 workflow endpoints] -.-> S2
  C2[C2 OpenAPI contract] -.-> E4
  C1[C1 database schema] -.-> S1[S1 OAuth2 flow] -.-> S3[S3 subscriptions] -.-> S4[S4 Service 2] -.-> S6
  F4[F4 token encryption] -.-> S3
  classDef critical stroke:#d73a4a,stroke-width:3px
  class G1,T1,E1,E3,E5,E6,S2,S6 critical
```

### Ordering rules

- "Before" evidence first: inside S3, the database dump is taken before token encryption is switched on; inside C5, the attack loop is recorded before rate limiting exists.
- ENG-EXT is proven by history: in S7, each new Service is committed alone, touching only that node and its registration.
- One store of run records (E6) for SYS-OBS, ENG-ADMIN and ENG-RETRY; one redaction helper (F1) for SYS-SECRETS and SEC-CRYPTO.

### Phase 1: contracts (07–08 Dec, ≈ 68 h)

| ID  | Task                                                                                                 | Epic        | h   | Blocked by | Feature               |
| --- | ---------------------------------------------------------------------------------------------------- | ----------- | --- | ---------- | --------------------- |
| G1  | Accept the stack ADRs ([#37](https://github.com/Nexlein/Area-Flow/issues/37))                        | plan        | 1×4 | —          |                       |
| T1  | Server scaffold (Fastify, TypeScript, lint, tests), its CI job, Compose with Postgres and Mailpit    | tooling     | 5   | G1         |                       |
| T2  | Client scaffold (Solid, Vite) with web and Android entry points, its CI job                          | tooling     | 5   | G1         |                       |
| C1  | Database schema for every MVP entity: users, identities, subscriptions, workflows, runs, hook state  | server-core | 3.5 | T1         |                       |
| C2  | OpenAPI contract for every MVP endpoint, error format, contract test                                 | server-core | 5.5 | T1         |                       |
| E1  | Node type interface, registry at startup, workflow format, Timer Action                              | engine      | 7   | T1         | ENG-EXT               |
| F1  | Secrets and dependencies: `.env.example`, log redaction, blocking dependency scan, accepted findings | features    | 7   | T1, T2     | SYS-SECRETS, SEC-DEPS |
| F2  | ADRs: workflow engine, hooks and exactly-once detection                                              | features    | 4   | E1         | ENG-ADR               |
| F3  | Job queue: ADR, then the queue and a separate worker in Compose, concurrency by configuration        | features    | 7.5 | G1, T1     | ENG-ASYNC, ENG-ADR    |
| F4  | Token encryption: authenticated cipher, key from the environment, rotation, tampered token refused   | features    | 4   | T1         | SEC-CRYPTO            |
| F5  | Image pipeline: build, tag by commit, push to the registry; README status badge                      | features    | 4   | T1         | SYS-RELEASE           |
| S1  | OAuth apps registered with the providers; generic OAuth2 flow (authorization URL, state, callback)   | services    | 5   | C1         |                       |
| W1  | Web shell, API client from OpenAPI, two languages, auth and services screens                         | web         | 6   | T2, C2     |                       |

### Phase 2: build (09–11 Dec, ≈ 109 h)

| ID  | Task                                                                                                      | Epic        | h   | Blocked by | Feature       |
| --- | --------------------------------------------------------------------------------------------------------- | ----------- | --- | ---------- | ------------- |
| C3  | Local auth: registration, email confirmation, login, auth middleware                                      | server-core | 6   | C1         |               |
| C4  | OIDC login with PKCE, identity linking, redirect allow list, replayed callbacks rejected, `auth.md`       | server-core | 8.5 | C3, S1     | SEC-AUTH      |
| C5  | Rate limiting on registration and login, the attack loop recorded before it                               | server-core | 4   | C3         | SEC-AUTH      |
| E2  | Validation at save: structure bounds, key paths, parameters                                               | engine      | 4.5 | E1, C1     |               |
| E3  | Key path substitution, missing-value rule, condition evaluator                                            | engine      | 3.5 | E1         |               |
| E4  | Workflow endpoints: create, edit, enable, disable, list runs                                              | engine      | 3.5 | E2, C2     |               |
| E5  | Executor in the worker: chain, branches, failure semantics                                                | engine      | 7   | E2, E3, F3 | ENG-ASYNC     |
| E6  | Run recording, finished runs immutable in the database                                                    | engine      | 4.5 | E5         | SYS-OBS       |
| S2  | Hooks: scheduler, exactly-once detection, restart-safe dispatch to the executor                           | services    | 6   | E4, E6     |               |
| S3  | Subscriptions: encrypted token storage, refresh, endpoints, `about.json`; database dump before encryption | services    | 6.5 | S1, F4     | SEC-CRYPTO    |
| S4  | Service 2 (OAuth2): Action, REAction, timeouts on its calls                                               | services    | 5.5 | S3         | ENG-ASYNC     |
| S5  | Service 3 (OAuth2): Action, REAction                                                                      | services    | 4   | S3         |               |
| F6  | Retries: growing delays, idempotency keys, dead-letter store and replay endpoint                          | features    | 8.5 | E6         | ENG-RETRY     |
| F7  | Health endpoint per dependency, under one second; stop-the-database demo                                  | features    | 4   | F3, C4     | SYS-HEALTH    |
| F8  | Admin back end: role, disable users and Services, inspect workflows without tokens, audit trail           | features    | 6.5 | C3, S2     | ENG-ADMIN     |
| F9  | Templates back end: versioned format, export, import bound to subscriptions, tampered file rejected       | features    | 7.5 | E2, S3     | ENG-TEMPLATES |
| W2  | Builder: trigger, reactions, one condition, key paths, save errors                                        | web         | 9.5 | W1, E4, S3 |               |
| W3  | Web workflow list with on/off switch, run history, OIDC button                                            | web         | 4.5 | E4, C4     |               |
| T3  | Compose: web build served, Android APK built                                                              | tooling     | 5   | T1, T2     |               |

### Phase 3: integrate (12–14 Dec, ≈ 72 h)

| ID  | Task                                                                                                               | Epic     | h   | Blocked by | Feature                  |
| --- | ------------------------------------------------------------------------------------------------------------------ | -------- | --- | ---------- | ------------------------ |
| S6  | **First end-to-end workflow** (12 Dec): trigger, two reactions, one condition; Compose test; no secret in its logs | services | 7.5 | S2, S4, T3 | SYS-SECRETS              |
| S7  | Services 4 (OAuth2) and 5 (no auth), each committed alone                                                          | services | 6   | S3         | ENG-EXT                  |
| M1  | Mobile: server address setting, local and OIDC login with the same protections as the web                          | mobile   | 7   | T2, C4     | SEC-AUTH                 |
| M2  | Mobile: workflow list with on/off switch, run history, device and TalkBack check                                   | mobile   | 5   | M1, E4     |                          |
| W4  | Web: WCAG AA pass, translations over the main flow, first audit notes                                              | web      | 4.5 | W2, W3     |                          |
| F10 | Metrics in Prometheus format; web views of run stats and dead letters                                              | features | 7.5 | E6, F6     | SYS-OBS, ENG-RETRY       |
| F11 | Grafana dashboard provisioned with Compose (`slip-first`)                                                          | features | 3.5 | F10        | SYS-OBS                  |
| F12 | Web admin and template screens (`slip-first`)                                                                      | features | 6   | F8, F9     | ENG-ADMIN, ENG-TEMPLATES |
| F13 | Scheduled backups outside the database container, one-command restore, destroy-and-restore demo                    | features | 6.5 | T1         | SYS-BACKUP               |
| F14 | Tagged releases with the APK and a changelog; deployment from the published images, version reported               | features | 5   | F5, T3     | SYS-RELEASE              |
| F15 | Automatic rollback on a failed check; one command redeploys any release (`slip-first`)                             | features | 3.5 | F14        | SYS-RELEASE              |
| D1  | Architecture docs: workflow model and failure semantics, persistence model, hooks                                  | docs     | 4   | E5, S2     |                          |
| D2  | README; HOWTOCONTRIBUTE procedure, rehearsed by adding a trivial node type                                         | docs     | 5.5 | S7         | ENG-EXT                  |

### Phase 4: proof (15 Dec, code freeze at 18:00, ≈ 13 h)

| ID  | Task                                                                                                            | Epic     | h   | Blocked by     | Feature                        |
| --- | --------------------------------------------------------------------------------------------------------------- | -------- | --- | -------------- | ------------------------------ |
| F16 | SEC evidence notes: SEC-DEPS, SEC-CRYPTO, SEC-AUTH                                                              | features | 7.5 | F1, S3, C5, M1 | SEC-DEPS, SEC-CRYPTO, SEC-AUTH |
| F17 | Feature demos (worker restart, retry replay) and one row per feature in [`../features/`](../features/README.md) | features | 5.5 | all features   | all                            |

### Phase 5: release (16 Dec, ≈ 7.5 h)

| ID  | Task                                                                                                                                                         | Epic | h   | Blocked by |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- | --- | ---------- |
| D3  | Plan update and analysis of what changed ([`README.md`](README.md#changes-since-the-plan)); release PR `dev` → `main`; demo rehearsal and fallback recording | docs | 7.5 | everything |

### Open decisions blocking tasks

| Decision                                                                             | Blocks           | Where it is recorded                             |
| ------------------------------------------------------------------------------------ | ---------------- | ------------------------------------------------ |
| Stack ADRs 0001 to 0004                                                              | Everything       | #37                                              |
| Job queue: Postgres-backed or Redis-backed                                           | F3, E5           | The ADR of F3                                    |
| The five Services, and whether one calls user-typed URLs (then SEC-SSRF is selected) | S1, S4, S5, S7   | [`features-selection.md`](features-selection.md) |
| Deploy target and image registry                                                     | F5, F14, F15     | An ADR                                           |
| New dependencies: queue library, rate limiting, Prometheus client, Grafana           | F3, C5, F10, F11 | Their ADR or PR                                  |

## Balance

Checked at each milestone: work spread fairly (subject).

| Member          | Tasks | Estimate |
| --------------- | ----- | -------- |
| Nexlein         |       |          |
| Saitamadupauvre |       |          |
| TeddyBertrand   |       |          |
| Quinceyyyy      |       |          |
