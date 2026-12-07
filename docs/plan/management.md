# Project management: method and tools

**Status:** To do

## Method

| Option considered | Fits a four-person team over a few weeks because | Does not fit because |
| ----------------- | ------------------------------------------------ | -------------------- |
|                   |                                                  |                      |

**Chosen:** method and why, in two or three lines.

| Ritual | When | Length |
| ------ | ---- | ------ |

## Tools

| Need                     | Tool                                                                                                                                                                                                                        | Status    |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Task tracking            | GitHub Issues ("Task" template, with a user story), milestones Plan then one per MVP phase, labels by color family ([task breakdown](task-breakdown.md#labels))                                                             | Set up    |
| Board view               | GitHub Project [Area-Flow #12](https://github.com/users/Nexlein/projects/12), cards moved by [`project-board.yml`](../../.github/workflows/project-board.yml): Backlog → Ready → In progress → In review → On dev → On main | Set up    |
| Code review              | PRs into `dev`, releases `dev` → `main`: CI, approval optional                                                                                                                                                              | Set up    |
| Automation               | GitHub Actions (CI, Epitech mirror, project board), Dependabot, Renovate (`mise.toml`)                                                                                                                                      | Set up    |
| Local quality gates      | Git hooks in `.husky/`: secret scan, Prettier, typecheck and tests on push, commit format                                                                                                                                   | Set up    |
| Documentation, decisions | Markdown in `docs/`, ADRs in `docs/adr/`                                                                                                                                                                                    | Set up    |
| Communication            |                                                                                                                                                                                                                             | To choose |
| Mock-ups                 |                                                                                                                                                                                                                             | To choose |

## Working agreement

Every task is an issue; every change is a pull request that names it with `Closes #N` (the issue closes when the change reaches `main` with the next release). Done = the issue's "Done when" is observable, checks pass, docs and ADRs updated. Git flow: [`../../HOWTOCONTRIBUTE.md`](../../HOWTOCONTRIBUTE.md).
