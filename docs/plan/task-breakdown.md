# Task breakdown

One GitHub issue per task ([Nexlein/Area-Flow](https://github.com/Nexlein/Area-Flow/issues), "Task" template): goal, "Done when", owner, due date, estimate, dependencies as "blocked by". Each issue gets a GitHub milestone (Plan, MVP, Final), one epic and the labels below. This file is the overview; the issues hold the detail.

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

Each issue has one `epic:`, one `size:` and one `phase:` label, plus flags when they apply. The type (feat, fix, docs…) is in the Conventional Commits title, not in a label.

| Family     | Labels                                                                                                                                                                                                       | Rule                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| `epic:`    | `plan`, `tooling`, `server-core`, `engine`, `services`, `web`, `mobile`, `features`, `docs`                                                                                                                  | Exactly one, from the epics above     |
| `size:`    | `S` ≤ 1.5 h · `M` 2–2.5 h · `L` 3–4 h (AI-assisted, review not included)                                                                                                                                     | Exactly one; a task over 4 h is split |
| `phase:`   | `1 contracts`, `2 build`, `3 integrate`, `4 proof`, `5 release`                                                                                                                                              | Exactly one for an MVP issue          |
| `feature:` | One per selected feature, e.g. `feature: ENG-RETRY`                                                                                                                                                          | With `epic: features`                 |
| Flags      | `critical-path` (zero float: if it slips, the MVP slips) · `contract` (changes a shared shape: schema, interface, OpenAPI) · `slip-first` (first to move to the Final when behind) · `bug` · `accessibility` | Zero or more                          |

## MVP roadmap

Tasks of half a day or less (bootstrap rule), with predecessors. Owners: to assign by the team. Hours are AI-assisted estimates: ×0.5 for boilerplate, ×0.7 for core logic, ×0.8–1 for external systems and devices.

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

The plan holds only at about 8 h per person per day, weekend included. If behind, the `slip-first` tasks move to the start of the Final: the architecture they depend on is already in place.

### Critical path

The longest chain of dependent tasks: a delay on a thick-bordered task delays the first end-to-end run (IN1, 12 Dec), then the MVP. Dashed arrows are the chains that join it; the OAuth2 chain depends on third parties, so it is the next most at risk.

```mermaid
flowchart LR
  G1[G1 stack accepted] --> CT4[CT4 workflow format] --> EN2[EN2 validation] --> EN9[EN9 workflow endpoints] --> EN10[EN10 enable and runs] --> HK1[HK1 scheduler] --> HK2[HK2 exactly once] --> HK3[HK3 hook to executor] --> IN1([IN1 first end-to-end run])
  G1 --> CT6[CT6 OpenAPI workflows] --> EN9
  EN2 -.-> EN6[EN6 executor] -.-> EN7[EN7 run recording] -.-> HK3
  G1 --> ADR3[ADR3 job queue] -.-> ASY1[ASY1 queue and worker] -.-> ASY2[ASY2 runs in the worker]
  EN6 -.-> ASY2
  OA4[OA4 OAuth apps] -.-> OA1[OA1 OAuth2 flow] -.-> OA2[OA2 token storage] -.-> SV2[SV2 Service 2] -.-> IN1
  CRY1[CRY1 token encryption] -.-> OA2
  classDef critical stroke:#d73a4a,stroke-width:3px
  class G1,CT4,EN2,EN9,EN10,HK1,HK2,HK3,IN1 critical
```

### Ordering rules

- "Before" evidence first: CRY0 (database dump before encryption) and AUTH0 (attack loop before rate limiting) are captured before the protection is merged.
- ENG-EXT is proven by history: the commits adding SV4 and SV5 touch only that node and its registration.
- One store of run records for SYS-OBS, ENG-ADMIN and ENG-RETRY; one redaction helper (SECR2) for SYS-SECRETS and SEC-CRYPTO.

### Phase 1: contracts (07–08 Dec)

| ID    | Task                                                                                   | Epic        | h   | Blocked by |
| ----- | -------------------------------------------------------------------------------------- | ----------- | --- | ---------- |
| G1    | Accept the stack ADRs ([#37](https://github.com/Nexlein/Area-Flow/issues/37))          | plan        | 1×4 | —          |
| TL1   | Server scaffold: Fastify, TypeScript, lint, tests                                      | tooling     | 2   | G1         |
| TL2   | Client scaffold: Solid, Vite, router, lint, tests                                      | tooling     | 2   | G1         |
| TL3   | Capacitor Android entry point, local APK build                                         | tooling     | 2   | TL2        |
| TL4   | CI: server lint, tests, build                                                          | tooling     | 1   | TL1        |
| TL5   | CI: client lint, tests, build                                                          | tooling     | 1   | TL2        |
| TL6   | Compose: Postgres, server image, Mailpit                                               | tooling     | 2   | TL1        |
| CT1   | Schema: users, identities, sessions                                                    | server-core | 1.5 | TL1        |
| CT2   | Schema: subscriptions, workflows, nodes, runs, hook state                              | engine      | 2   | TL1        |
| CT3   | Node type and Service interfaces: parameters, published keys, poll, execute            | engine      | 2   | TL1        |
| CT4   | Workflow definition format, in `workflow-model.md`                                     | engine      | 1   | —          |
| CT5   | OpenAPI: auth endpoints                                                                | server-core | 1.5 | TL1        |
| CT6   | OpenAPI: workflows, runs, services, subscriptions                                      | server-core | 2   | TL1        |
| CT7   | Error format and contract test harness                                                 | server-core | 2   | CT5        |
| EN1   | Node registry: load the Services                                                       | engine      | 1.5 | CT3        |
| EN2   | Validation at save: structure bounds (linear, one condition, two branches, no merge)   | engine      | 2.5 | CT4        |
| EN4   | Key path substitution and the missing-value rule                                       | engine      | 2   | CT4        |
| SV1   | Timer Service: Action                                                                  | services    | 1   | CT3        |
| OA4   | Register the OAuth apps (3 providers) and the OIDC provider                            | services    | 2   | —          |
| OA1   | OAuth2 flow: authorization URL, state, callback                                        | services    | 3   | CT2        |
| WB1   | Web shell, API client from OpenAPI, English and French set up                          | web         | 2   | TL2        |
| WB2   | Register, confirm and login screens                                                    | web         | 2   | WB1, CT5   |
| WB4   | Services list, connect and disconnect                                                  | web         | 2   | CT6        |
| SECR1 | `.env.example` with every variable; secrets only through the environment in Compose    | features    | 1.5 | TL6        |
| SECR2 | Log redaction of tokens and passwords                                                  | features    | 2.5 | TL1        |
| DEPS1 | Dependency scan blocking PRs at high severity, server and client                       | features    | 1.5 | TL4, TL5   |
| DEPS2 | Accepted-findings file; how a new vulnerability reaches us                             | features    | 1.5 | DEPS1      |
| ADR3  | ADR: job queue for asynchronous execution                                              | features    | 2.5 | G1         |
| ADR1  | ADR: workflow engine model                                                             | features    | 2.5 | CT4        |
| ADR2  | ADR: hooks and exactly-once detection                                                  | features    | 1.5 | CT2        |
| EXT1  | Node interface covers validation and execution; registration at startup                | features    | 1.5 | CT3        |
| ASY1  | Job queue and a separate worker process in Compose                                     | features    | 3.5 | ADR3, TL6  |
| CRY1  | Token encryption module: authenticated cipher, key id, key from the environment        | features    | 2.5 | TL1        |
| REL1  | On merge into `main`: build the images, tag them with the commit, push to the registry | features    | 2.5 | TL6        |
| REL2  | Status badge in the README                                                             | features    | 1.5 | —          |

### Phase 2: build (09–11 Dec)

| ID    | Task                                                                                    | Epic        | h   | Blocked by    |
| ----- | --------------------------------------------------------------------------------------- | ----------- | --- | ------------- |
| AU1   | Registration with password hashing                                                      | server-core | 2   | CT1           |
| AU2   | Email confirmation: token and mail through Mailpit                                      | server-core | 2   | AU1, TL6      |
| AU3   | Login, session, auth middleware                                                         | server-core | 2   | AU1           |
| AU4   | OIDC on the server: authorization code with PKCE                                        | server-core | 3   | AU3, OA4      |
| AU5   | OIDC identity linking to local users                                                    | server-core | 2   | AU4           |
| EN3   | Validation at save: key paths and parameters against declarations                       | engine      | 2   | EN1, EN2      |
| EN5   | Condition evaluator                                                                     | engine      | 1.5 | CT4           |
| EN6   | Executor: walk the chain and the branches                                               | engine      | 3   | EN2, EN4, EN5 |
| EN7   | Run recording: run and step status, errors                                              | engine      | 2   | EN6, CT2      |
| EN8   | Failure semantics: stop, record, document                                               | engine      | 1.5 | EN7           |
| EN9   | Workflow endpoints: create, read, update, delete, with validation                       | engine      | 2   | EN2, CT6      |
| EN10  | Enable, disable and run list endpoints                                                  | engine      | 1.5 | EN9           |
| HK1   | Scheduler loop polling the enabled triggers                                             | services    | 2   | EN10          |
| HK2   | Exactly-once detection: occurrence id, unique constraint, stored cursor                 | services    | 2.5 | HK1, CT2      |
| OA2   | Token storage on the server, encrypted, and refresh                                     | services    | 2   | OA1, CRY1     |
| OA3   | Subscription endpoints: list, connect, disconnect                                       | services    | 1.5 | OA2           |
| SV0   | `about.json` from the node registry                                                     | services    | 1.5 | EN1           |
| SV2a  | Service 2 (OAuth2): Action                                                              | services    | 2   | OA2           |
| SV2b  | Service 2 (OAuth2): REAction                                                            | services    | 2   | OA2           |
| SV3a  | Service 3 (OAuth2): Action                                                              | services    | 2   | OA2           |
| SV3b  | Service 3 (OAuth2): REAction                                                            | services    | 2   | OA2           |
| TL7   | Compose: web build served                                                               | tooling     | 2   | TL2           |
| WB3   | OIDC login button and callback                                                          | web         | 1.5 | AU4           |
| WB5   | Builder: trigger and its parameter form from `about.json`                               | web         | 2.5 | SV0           |
| WB6   | Builder: reaction chain (add, remove, reorder)                                          | web         | 2.5 | WB5           |
| WB7   | Builder: condition with two branches                                                    | web         | 2.5 | WB6           |
| WB8   | Builder: key path helper and display of save errors                                     | web         | 2   | WB7, EN3      |
| WB9   | Workflow list and on/off switch                                                         | web         | 1.5 | EN10          |
| WB10  | Run history                                                                             | web         | 1.5 | EN7           |
| DC4   | `auth.md`: identity linking, lifecycle of delegated credentials                         | docs        | 1   | AU5, OA2      |
| ASY2  | The API and the hooks enqueue runs; the worker executes them                            | features    | 2.5 | ASY1, EN6     |
| ASY3  | Documented timeouts on every third-party call                                           | features    | 1.5 | SV2a          |
| ASY4  | Worker concurrency set by configuration                                                 | features    | 1.5 | ASY1          |
| RTY1  | Bounded retries with growing delays, set by configuration                               | features    | 2.5 | EN8           |
| RTY2  | Idempotency keys so a retried REAction never repeats its side effect                    | features    | 2.5 | RTY1          |
| RTY3  | Dead-letter store and replay endpoint                                                   | features    | 3.5 | RTY1          |
| OBS1  | Finished run records cannot be rewritten, enforced in the database                      | features    | 2.5 | EN7           |
| HLT1  | Health endpoint: database, auth providers, worker, each separately, under one second    | features    | 2.5 | ASY1, AU4     |
| AUTH0 | Record the attack loop on login before rate limiting exists                             | features    | 1.5 | AU3           |
| AUTH1 | Exact redirect allow list; replayed callbacks rejected                                  | features    | 2.5 | AU4           |
| AUTH2 | Rate-limited registration and login (429 and a retry signal); attempts recorded         | features    | 2.5 | AUTH0         |
| CRY0  | Dump the database before encryption is switched on                                      | features    | 1.5 | OA1           |
| ADM1  | Admin role, guard, user endpoints (inspect, disable)                                    | features    | 2.5 | AU3           |
| ADM2  | Disable a Service so its workflows stop triggering; inspect workflows without tokens    | features    | 2.5 | ADM1, HK1     |
| ADM3  | Audit trail of admin actions: actor and time                                            | features    | 1.5 | ADM1          |
| TPL1  | Template format v1, documented and versioned; export endpoint                           | features    | 2.5 | EN2           |
| TPL2  | Import binds to the user's subscriptions; a missing one is named and nothing is created | features    | 2.5 | TPL1, OA3     |
| TPL3  | Tampered or invalid templates rejected at import                                        | features    | 2.5 | TPL2          |

### Phase 3: integrate (12–14 Dec)

| ID    | Task                                                                                                | Epic     | h   | Blocked by           |
| ----- | --------------------------------------------------------------------------------------------------- | -------- | --- | -------------------- |
| HK3   | Hook → executor, restart-safe test                                                                  | services | 1.5 | HK2, EN7             |
| IN1   | **First end-to-end workflow**: trigger, two reactions, one condition (12 Dec)                       | services | 4   | HK3, SV1, SV2a, SV2b |
| IN2   | End-to-end test on Compose                                                                          | tooling  | 2   | IN1, TL8             |
| TL8   | Compose: Android APK builder image and artifact                                                     | tooling  | 3   | TL3                  |
| SV4a  | Service 4 (OAuth2): Action, committed alone (ENG-EXT proof)                                         | services | 2   | OA2                  |
| SV4b  | Service 4 (OAuth2): REAction, committed alone                                                       | services | 2   | OA2                  |
| SV5a  | Service 5 (no auth): Action, committed alone                                                        | services | 1   | CT3                  |
| SV5b  | Service 5 (no auth): REAction, committed alone                                                      | services | 1   | CT3                  |
| MB1   | Server address setting, saved on the device                                                         | mobile   | 1.5 | TL3                  |
| MB2   | Local login                                                                                         | mobile   | 1.5 | MB1, AU3             |
| MB3   | OIDC redirect on Android (app link)                                                                 | mobile   | 2.5 | MB2, AU5             |
| MB4   | Workflow list and on/off switch                                                                     | mobile   | 1.5 | MB2, EN10            |
| MB5   | Run history                                                                                         | mobile   | 1.5 | MB4                  |
| MB6   | Device install, TalkBack, WCAG AA pass                                                              | mobile   | 2   | MB5                  |
| WB11  | WCAG AA pass on the web: axe, keyboard, contrast                                                    | web      | 2.5 | WB2–WB10             |
| WB12  | Translations complete over the main flow                                                            | web      | 1   | WB2–WB10             |
| DC2   | `persistence-model.md`                                                                              | docs     | 1   | CT1, CT2             |
| DC3   | `hooks.md`                                                                                          | docs     | 1   | HK3                  |
| DC5   | README: setup, operation, API                                                                       | docs     | 1.5 | TL8                  |
| DC6   | HOWTOCONTRIBUTE: adding a Service, Action, REAction or node type                                    | docs     | 1.5 | CT3                  |
| DC8   | First accessibility audit notes                                                                     | docs     | 1   | WB11                 |
| OBS2  | Metrics over HTTP in Prometheus format: runs, failure rate, duration                                | features | 2.5 | OBS1                 |
| OBS3  | Prometheus and a provisioned Grafana dashboard come up with Compose (`slip-first`)                  | features | 3.5 | OBS2, TL6            |
| OBS4  | Web view: runs over a period, the workflow that fails most                                          | features | 2.5 | OBS1                 |
| ADM4  | Web admin screens, linking to run records (`slip-first`)                                            | features | 3.5 | ADM2, ADM3           |
| TPL4  | Web export and import screens (`slip-first`)                                                        | features | 2.5 | TPL3                 |
| RTY4  | Web dead-letter list with a replay button                                                           | features | 2.5 | RTY3                 |
| BAK1  | Scheduled, timestamped backups stored outside the database container                                | features | 2.5 | TL6                  |
| BAK2  | One-command restore; worst-case data loss stated                                                    | features | 2.5 | BAK1                 |
| REL3  | A version tag creates a release with the APK and a generated changelog                              | features | 2.5 | REL1, TL8            |
| REL4  | Deployment pulls the published images; the server reports its version                               | features | 2.5 | REL1                 |
| REL5  | Failed post-deploy check rolls back automatically; one command redeploys any release (`slip-first`) | features | 3.5 | REL4                 |
| CRY2  | Key rotation command and doc; a tampered token is refused                                           | features | 1.5 | CRY1                 |
| AUTH3 | The same protections on the mobile login                                                            | features | 1.5 | MB3, AUTH1           |
| SECR3 | Test: no secret or token in the logs of a full run                                                  | features | 1.5 | IN1, SECR2           |

### Phase 4: proof (15 Dec, code freeze at 18:00)

| ID   | Task                                                                                             | Epic     | h   | Blocked by          |
| ---- | ------------------------------------------------------------------------------------------------ | -------- | --- | ------------------- |
| DC1  | `workflow-model.md`: model, failure semantics, missing-value rule                                | docs     | 2   | EN8                 |
| EV1  | SEC-DEPS evidence note                                                                           | features | 2.5 | DEPS2               |
| EV2  | SEC-CRYPTO evidence note                                                                         | features | 2.5 | CRY0, CRY2, SECR3   |
| EV3  | SEC-AUTH evidence note                                                                           | features | 2.5 | AUTH0, AUTH2, AUTH3 |
| EXT2 | HOWTOCONTRIBUTE procedure, rehearsed by adding a trivial node type                               | features | 2.5 | DC6, SV5b           |
| ASY5 | Demo: stop the worker, queue work, restart, nothing lost                                         | features | 1.5 | ASY2                |
| RTY5 | Doc: how retry, persistence and idempotency depend on each other                                 | features | 1.5 | RTY2, RTY3          |
| HLT2 | Demo and doc: stop the database, see it named in the health check                                | features | 1.5 | HLT1                |
| BAK3 | Demo: destroy data, restore it                                                                   | features | 1.5 | BAK2                |
| FEAT | One row per feature in [`../features/`](../features/README.md): where each criterion is observed | features | 2.5 | all features        |

### Phase 5: release (16 Dec)

| ID  | Task                                                                                       | Epic | h     | Blocked by |
| --- | ------------------------------------------------------------------------------------------ | ---- | ----- | ---------- |
| DC7 | Plan update and analysis of what changed ([`README.md`](README.md#changes-since-the-plan)) | docs | 1.5   | —          |
| RLS | Release PR `dev` → `main`, demo rehearsal, fallback recording                              | docs | 1.5×4 | everything |

### Open decisions blocking tasks

| Decision                                                                             | Blocks                  | Where it is recorded                             |
| ------------------------------------------------------------------------------------ | ----------------------- | ------------------------------------------------ |
| Stack ADRs 0001 to 0004                                                              | Everything              | #37                                              |
| Job queue: Postgres-backed or Redis-backed                                           | ASY1 and after          | ADR3                                             |
| The five Services, and whether one calls user-typed URLs (then SEC-SSRF is selected) | OA4, SV2–SV5            | [`features-selection.md`](features-selection.md) |
| Deploy target and image registry                                                     | REL1, REL4, REL5        | An ADR                                           |
| New dependencies: queue library, rate limiting, Prometheus client, Grafana           | ASY1, AUTH2, OBS2, OBS3 | Their ADR or PR                                  |

## Balance

Checked at each milestone: work spread fairly (subject).

| Member          | Tasks | Estimate |
| --------------- | ----- | -------- |
| Nexlein         |       |          |
| Saitamadupauvre |       |          |
| TeddyBertrand   |       |          |
| Quinceyyyy      |       |          |
