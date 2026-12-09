# How to contribute

Developer setup, git flow, and how to extend the product. Running the product: [`README.md`](README.md).

## 1. Setup

Needs Git, Node.js 26 and Docker Compose v2. [mise](https://mise.jdx.dev) installs the tools of `mise.toml` (Node 26, exact versions of gitleaks, actionlint and shellcheck); without gitleaks, the pre-commit hook falls back to a short regex list.

```bash
git clone git@github.com:Nexlein/Area-Flow.git && cd Area-Flow
mise install   # optional
npm install    # repo tooling and the workspaces; points git at the hooks in .husky/
docker compose up --build   # server on http://localhost:8080, PostgreSQL, Mailpit inbox on http://localhost:8025
```

| Workspace | Folder    | Commands (from the root)                                                                                                                                                                          |
| --------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server    | `server/` | `npm start -w server` (needs `DATABASE_URL`) · `npm run check -w server` (lint, typecheck, tests)                                                                                                 |
| Client    | `client/` | `npm run dev -w client` (web, http://localhost:5173) · `npm run dev:mobile -w client` · `npm run check -w client` (lint, typecheck, tests, build) · `npm run apk -w client` (debug APK in Docker) |

The client is one Solid codebase with two entry points ([ADR 0002](docs/adr/0002-frontend-solid-capacitor.md)): code in `src/shared/` serves both, `src/web/` and `src/mobile/` only their own app. The Android project is generated inside the Docker build by `cap add android` and never committed, so the repository stays TypeScript only; the APK lands in `client/build/apk/` and needs no local JDK or Android SDK.

```mermaid
flowchart LR
  SH[src/shared] --> WEB[src/web<br/>index.html] -->|vite build| DW[dist/web<br/>served page]
  SH --> MOB[src/mobile<br/>mobile/index.html] -->|vite build --mode mobile| DM[dist/mobile]
  DM -->|Docker: cap add android, Gradle| APK[build/apk<br/>area-flow-debug.apk]
```

The server reads `PORT` (default 8080) and `DATABASE_URL` (required, `postgres://`) from the environment and refuses to start without a valid value. Docker Compose sets both.

In a new git worktree, run `npm ci` once: the hooks already run there, but `pre-commit` stops until the dependencies exist.

## 2. Git flow

```mermaid
flowchart LR
  I[Issue<br/>Task template] --> B[Branch from dev<br/>feat/ fix/ docs/ chore/] -->|PR, Closes #N| D[dev<br/>integration]
  D -->|release PR| M[main<br/>delivered] -->|CI green| E[Epitech repository<br/>graded]
```

| Branch | Receives                                             | Rules (rulesets)                                                                                                                |
| ------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `dev`  | Feature PRs, Dependabot and Renovate version updates | PR only · CI green · branch up to date · no approval required · conversations resolved · no force-push or deletion              |
| `main` | Release PRs from `dev`; Dependabot security updates  | Same, except the branch need not be up to date (a release PR is already tested on `dev`); CI rejects a PR from any other branch |

- **Release:** before every milestone deadline, a PR `dev` → `main`, merged with a merge commit. Only `main` reaches the Epitech repository.
- **Back-merge:** after anything lands on `main` without coming from `dev` (a Dependabot security update), merge `main` back into `dev` through a branch, since a pull request from `main` itself is never up to date with `dev`: `git switch -c chore/back-merge origin/dev`, `git merge origin/main`, push, then a PR into `dev` titled `chore(release): merge main back into dev`.
- **Merge method:** release and back-merge PRs always use a merge commit, never squash, or the branches diverge (the `main` ruleset allows merge commits only). Feature PRs: squash if one commit, merge commit otherwise. Rebase merging is disabled.
- **PR title:** becomes the commit message (squash or merge), so it follows Conventional Commits too, checked by CI with the `commit-msg` rule. Rename Dependabot security PRs, e.g. `fix(deps): ...`. Releases: `chore(release): ...`.
- **`Closes #N`:** written in the PR description, it is copied into that commit; the issue closes when the change reaches `main` with the next release.
- **Admin:** the repository admin may bypass the `dev` and `main` rulesets, only by merging a pull request. The required CI check has no bypass: nobody merges a red pull request.
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org), `type(scope): subject`, `type` in `feat fix docs style refactor perf test build ci chore revert` (the `commit-msg` hook checks it). Never `--no-verify`.
- **Epitech repository:** never push by hand: the mirror only fast-forwards and would stop.
- **Board:** the card of an issue moves by itself on the [board](https://github.com/users/Nexlein/projects/12): opened → Backlog (P1 by default), assigned → Ready, a draft pull request with `Closes #N` → In progress, ready for review → In review, merged into `dev` → On dev, released to `main` → On main and the issue closes. Moves go forward only, except three steps back: a pull request back to draft or closed unmerged (In review → In progress), the last assignee removed (Ready → Backlog), an issue reopened (starts over). It works once `project-board.yml` and its script are on `main`, from the next release.
- **`.claude/codemap.md`:** if it conflicts, or is stale after GitHub's "Update branch" (no hook runs there), run `npm run codemap`, then commit.

## 3. Automation

| Hook or command                     | When                                         | Does                                                                                                                                                                                  |
| ----------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pre-commit`                        | each commit                                  | Secret scan (gitleaks with `.gitleaks.toml`, `.env` blocked), Prettier on staged files, code map                                                                                      |
| `commit-msg`                        | each commit                                  | Conventional Commits check                                                                                                                                                            |
| `pre-push`                          | each push                                    | `npm run check`                                                                                                                                                                       |
| `npm run check`                     | pre-push, CI                                 | Formatting of tracked files, typecheck, tests, then each workspace's `check` (ESLint, typecheck, tests; the client also builds)                                                       |
| `npm run format`                    | by hand                                      | Prettier on tracked files (untracked ones are left alone)                                                                                                                             |
| `npm run codemap`                   | pre-commit, by hand                          | Regenerates `.claude/codemap.md` from the git index                                                                                                                                   |
| `npm test`                          | `check`                                      | Tests of the repo scripts, the secret scan and the `commit-msg` hook (`node --test`, TypeScript run by Node)                                                                          |
| CI (`ci.yml`)                       | each PR, push to `main`                      | PR title and commit messages, PR into `main` only from `dev` or Dependabot, gitleaks over the full history, actionlint, shellcheck on the hooks, `npm run check`, code map up to date |
| Project board (`project-board.yml`) | issue and PR events, push to `dev` or `main` | Moves the issue's card on the board (flow in section 2); closes the issue when it reaches `main`                                                                                      |

Repo tooling and the server are TypeScript only, run by Node 26 without a build; the client is built by Vite and tested with Vitest, which reuse the same Solid transform. Each app is an npm workspace with its own `check` script, which the root `check` runs, so CI checks the client's lint, typecheck, tests and both builds on every pull request. The APK's Gradle build is not in CI: it runs with `npm run apk -w client`, and in Docker Compose once the Final adds it ([backlog](docs/plan/task-breakdown.md#final-backlog)).

On GitHub's side (repository settings): secret scanning with push protection, Dependabot alerts and security updates, CodeQL code scanning (default setup: TypeScript and workflows), actions required to be pinned by commit SHA, and private vulnerability reporting. The board token `PROJECT_TOKEN` (classic, scope `project` only) is a secret of the `project-board` environment, which only deploys from `main` and `dev`.

## 4. When you change…

| You change                   | Also update                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| A technical choice           | An ADR from [`docs/adr/0000-template.md`](docs/adr/0000-template.md), indexed                                       |
| An endpoint the clients call | The OpenAPI description, errors included, in the same PR                                                            |
| Behavior                     | [`docs/architecture/`](docs/architecture/README.md); a feature's row in [`docs/features/`](docs/features/README.md) |
| A SEC feature                | Its evidence note from [`docs/security/0000-template.md`](docs/security/0000-template.md)                           |
| The plan                     | The changes table of [`docs/plan/README.md`](docs/plan/README.md)                                                   |
| A client screen              | Both languages present, the WCAG AA check of [`docs/accessibility/audit.md`](docs/accessibility/audit.md)           |

Code, comments, commits and docs: English. Every source file opens with a comment whose first sentence is its purpose; a Markdown file gives it in its first heading, or in a leading `<!-- -->` comment (the code map shows it).

## 5. Epitech mirror (maintainer)

- After CI passes on a push to `main`, [`mirror.yml`](.github/workflows/mirror.yml) pushes `main` to `EpitechPGE3-2026/G-YEP-500-MPL-5-1-area-1`.
- Students are not admin there, so no deploy key: it uses an SSH key of the owner's GitHub account (title "GitHub Action Mirror"), private half in the secret `SSH_PRIVATE_KEY` of the **`epitech-mirror` environment**.
- That environment only deploys from `main`: a workflow pushed on any other branch cannot read the key. `main` takes pull requests only, with no required approval: any member with write access can merge a workflow change that reads the key.
- The mirror copies the workflows too, but Actions cannot start in the Epitech repository (no minutes): every job excludes the `EpitechPGE3-2026` organization and is skipped there.
- Dependabot also reads the copied config there, and finds no `dev` branch to target.

> **Warning:** that key can push to every repository of the owner's account. Never print it, never store it as a repository secret; revoke it in GitHub settings if a copy is lost.

To replace the key:

1. Generate a key pair:

   ```bash
   ssh-keygen -t ed25519 -f area-mirror -N ""
   ```

2. Add `area-mirror.pub` to the account's SSH keys.
3. Store the private half in the environment secret:

   ```bash
   gh secret set SSH_PRIVATE_KEY --env epitech-mirror --repo Nexlein/Area-Flow < area-mirror
   ```

4. Delete both files (`area-mirror`, `area-mirror.pub`); until then `.gitignore` keeps them out of git.
5. Revoke the old key.
6. Re-run the last CI run of `main` (a manual run does not mirror):

   ```bash
   gh run rerun <id>
   ```

## 6. Extending the product

Each guide is written by the architecture task that builds the part ([task breakdown](docs/plan/task-breakdown.md#mvp-roadmap)), then followed by every slice. Reproducible as is: for ENG-EXT, a trivial node type is added from it during the defense.

### Server

| Add a…             | To write: files, interface, registration, published keys, tests      | Written by |
| ------------------ | -------------------------------------------------------------------- | ---------- |
| Endpoint           | TBD (domain folder, route schema, OpenAPI, error format, auth guard) | B2         |
| Table or column    | TBD (Prisma schema, migration, test database)                        | B1         |
| Service            | TBD (including its OAuth2 subscription and its `about.json` entry)   | B4         |
| Action             | TBD (including how its hook detects and identifies occurrences)      | B4         |
| REAction           | TBD (including parameters, side effects, retries)                    | B4         |
| Workflow node type | TBD (validation and execution; what must not change in the engine)   | B3         |

### Client

| Add a…    | To write: files, routing, API calls, texts, accessibility, tests | Written by |
| --------- | ---------------------------------------------------------------- | ---------- |
| Screen    | TBD (route, layout, typed API client, loading and error states)  | F1         |
| Component | [Add a component](#add-a-component)                              | F2         |
| Text      | [Add a text](#add-a-text)                                        | F2         |

#### Add a component

Shared components live in `client/src/shared/ui/`, so the Android client can reuse them; the web client uses them today. The [component gallery](client/src/web/screens/ComponentGallery.tsx) shows each one in use: copy from it.

| Component                  | Use it for                                                                        | Accessibility it gives you                                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `Page`                     | Every screen, with its translated `title`                                         | The `main` landmark, the screen's one `h1`, the browser tab title                                                                 |
| `Form`                     | Every form: an async `onSubmit` that calls the API and sets the server's `errors` | Busy until `onSubmit` settles, so no double submission; no reload; an error summary that then takes focus and links to each field |
| `TextField`, `SelectField` | One value: `label`, `hint`, `required`, `name` (unique in its Form)               | Label, hint and error read with the control; inside a `Form`, the error for its `name` shows on it                                |
| `Toggle`                   | On or off: `checked`, `onChange`                                                  | A switch operable with the keyboard; it moves only once `checked` follows, so a refused change shows                              |
| `Button`                   | An action: `variant` `primary` (one per screen), `secondary` or `danger`          | Never submits unless `type="submit"`; `busy` keeps focus and ignores presses                                                      |
| `Alert`                    | A message: `tone` `info`, `success`, `warning` or `error`                         | Its kind read aloud and shown by an icon, not only by colour; only errors interrupt                                               |
| `LanguageSwitcher`         | The language picker                                                               | Each language in its own name and `lang`                                                                                          |

1. Extend a component with a prop before adding a new one. A new one starts from a native element (`button`, `input`, `select`, `dialog`): keyboard and screen reader support come with it.
2. Write `client/src/shared/ui/Name.tsx` and `Name.module.css`. Colours, spacing, type, shape and motion come only from the variables of [`theme.css`](client/src/shared/ui/theme.css); a new colour gets its contrast pair in `client/test/theme.test.ts`.
3. Texts the component shows by itself, not passed by the screen, are `ui.*` keys ([Add a text](#add-a-text)).
4. Test it in `client/test/ui/name.test.tsx`: find elements by role and accessible name, drive them with `userEvent`, keyboard included, and end with `await expectAccessible(container)`.
5. Show it in the gallery, so reviewers see it.

`npm run check` then runs ESLint with `jsx-a11y-x` (strict) and Vitest with axe-core (WCAG 2.2 A and AA) on every component test. jsdom has no layout, so axe skips contrast there; `theme.test.ts` checks the colour tokens instead.

#### Add a text

Every text a user sees comes from `client/src/shared/i18n/`: `en.ts` is the reference dictionary, `fr.ts` must match it.

| Rule                                                                                   | Why                                                                                 |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Key `area.name`: `ui.*` for shared components, then one area per screen (`services.*`) | A text is found from its screen                                                     |
| Add the key to `en.ts` and `fr.ts` in the same commit                                  | A key missing from `fr.ts`, or unknown to `en.ts`, fails the typecheck              |
| Placeholders as `{name}`, filled by `t('gallery.saved', { name })`                     | A missing value fails the typecheck; a test checks both languages use the same ones |
| Whole sentences, never pieces joined in code                                           | Word order differs between languages                                                |
| Call `t(...)` inside JSX or a function, never once into a variable at setup            | Only then does the text follow a language switch                                    |
| Build error messages from keys at render time, as the gallery does                     | Errors already on screen change language too                                        |

Another language: a dictionary typed `Messages`, added to `dictionaries` and `localeNames` in `i18n.tsx`.
