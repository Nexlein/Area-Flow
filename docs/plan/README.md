# Plan

Milestone 1 deliverables ([subject](../subject/SUBJECT.md#1-plan)), then the plan updates. Dates: [`task-breakdown.md`](task-breakdown.md).

## Milestone 1 checklist

| Deliverable                                               | File                                                     | Owner         | Status                             |
| --------------------------------------------------------- | -------------------------------------------------------- | ------------- | ---------------------------------- |
| Front-end technology selection                            | [`tech-frontend.md`](tech-frontend.md)                   | TeddyBertrand | Draft, ADR 0002 accepted           |
| Back-end technology selection                             | [`tech-backend.md`](tech-backend.md)                     | TeddyBertrand | Draft, ADR 0001 accepted           |
| Back-end language comparison (evidence only, no decision) | [`tech-backend-languages.md`](tech-backend-languages.md) | TeddyBertrand | Draft, no ADR                      |
| Persistence technology selection                          | [`tech-persistence.md`](tech-persistence.md)             | Nexlein       | Draft, ADRs 0003 and 0004 proposed |
| Features selection, rationale and ownership               | [`features-selection.md`](features-selection.md)         |               | Proposed, 8 features, D = 12       |
| One architecture question per member                      | [`architecture-questions.md`](architecture-questions.md) |               | 1 of 4 (Nexlein)                   |
| Task breakdown                                            | [`task-breakdown.md`](task-breakdown.md), GitHub issues  |               | MVP roadmap reworked, 20 tasks     |
| Management method and tools                               | [`management.md`](management.md)                         |               | To do                              |

### Before the stack ADRs are accepted

Done: the team accepted ADRs 0001 to 0004 on 2026-12-07 (#37).

| Step                                                                                               | Owner         | Issue                                                 |
| -------------------------------------------------------------------------------------------------- | ------------- | ----------------------------------------------------- |
| Each member scores the four matrices alone ([`scores.md`](scores.md)) and records prior experience | All four      | [#34](https://github.com/Nexlein/Area-Flow/issues/34) |
| Rerun the Android probe (F6) on Capacitor 8, commit the front-end brief and logs                   | TeddyBertrand | [#35](https://github.com/Nexlein/Area-Flow/issues/35) |
| Run the back-end cold-read questions                                                               | TeddyBertrand | [#36](https://github.com/Nexlein/Area-Flow/issues/36) |
| Settle the front-end disagreement, accept ADRs 0001 to 0004                                        | All four      | [#37](https://github.com/Nexlein/Area-Flow/issues/37) |

### Stack proof of concept

One workflow on the four stack choices together, to show the stack covers the core of the subject without much code.

| Question                   | Answer                                                                                                    |
| -------------------------- | --------------------------------------------------------------------------------------------------------- |
| What it does               | Built on the web from `about.json`, run by the server with no client open, listed and toggled on Android  |
| Where                      | `poc/` on the branch `chore/stack-poc`, draft [#47](https://github.com/Nexlein/Area-Flow/pull/47)         |
| Why it is never merged     | The product code starts from its own issues; parts of the POC may be copied then, with their tests        |
| What it shows, demo script | [`poc/README.md`](https://github.com/Nexlein/Area-Flow/blob/chore/stack-poc/poc/README.md) on that branch |
| Not verified               | The APK on a device or an emulator; running or building on Windows                                        |

The three `tech-*.md` follow the shape of [`tech-backend.md`](tech-backend.md): what we compared, tests made, weighted matrix, decision (then an ADR).

Evaluators check:

- [ ] The main lines of the project are understood.
- [ ] Every member took part in the exploration.
- [ ] Stack, methods, tools and features are professionally justified.
- [ ] The plan covers the common base, the features, documentation, verification and the MVP deadline.

## Changes since the plan

Filled at the MVP and the Final.

| Date       | Change                                                                                                                                                                                                                        | Evidence                                                                                                                                   | Cost                                                                                                                                 | ADR                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| 2026-12-07 | MVP roadmap reworked ([task breakdown](task-breakdown.md#mvp-roadmap)): 48 tasks by layer in 5 phases → 20 tasks in 3 phases, architecture first then one full-stack slice per member; MVP scope cut to what the subject asks | The old roadmap needed ≈ 306 h against ≈ 240 h of capacity at 6 h a day; the layer split made most tasks wait on another member's contract | OIDC, mobile screens, four Services and most features move to the Final; the 45 old MVP issues are replaced                          | —                                                    |
| 2026-12-07 | Feature selection proposed down from D = 27 to D = 12 ([selection](features-selection.md)), team to confirm                                                                                                                   | ⅓ of 27 points at the MVP meant 9 points of feature work on top of the common base                                                         | Six features dropped (ENG-ASYNC, ENG-ADMIN, ENG-TEMPLATES, SYS-OBS, SYS-BACKUP, SYS-RELEASE); margin over D ≥ 8 shrinks from 19 to 4 | —                                                    |
| 2026-12-08 | The hooks ADR moves from B3 to B4 ([task breakdown](task-breakdown.md#mvp-roadmap)); B3 keeps the engine ADR                                                                                                                  | One decision per ADR (review of #126); detection and scheduling are designed and proven with the hook runner of B4                         | B4 gains an ADR to write by its due date                                                                                             | [0005](../adr/0005-workflow-engine-node-contract.md) |
| 2026-12-14 | Android wrapper moves from Capacitor 8 to 9, to be accepted by the team; Solid stays on 1.9                                                                                                                                   | `core` 9 already on `dev` with `android` and `cli` on 8; debug APK built on Capacitor 9.2.0                                                | Android 7.x phones can no longer install the app                                                                                     | [0007](../adr/0007-android-capacitor-9.md)           |
