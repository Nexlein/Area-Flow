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

| Add a…             | To write: files, interface, registration, published keys, tests                                                 | Written by |
| ------------------ | --------------------------------------------------------------------------------------------------------------- | ---------- |
| Endpoint           | TBD (domain folder, route schema, OpenAPI, error format, auth guard)                                            | B2         |
| Table or column    | TBD (Prisma schema, migration, test database)                                                                   | B1         |
| Service            | [Server: add a workflow node type](#server-add-a-workflow-node-type), step 1; OAuth2 settings: TBD              | B3, S1     |
| Action             | [Server: add a workflow node type](#server-add-a-workflow-node-type), `kind: 'trigger'`; how hooks poll it: TBD | B3, B4     |
| REAction           | [Server: add a workflow node type](#server-add-a-workflow-node-type), `kind: 'reaction'`; retries: TBD          | B3, B4     |
| Workflow node type | [Server: add a workflow node type](#server-add-a-workflow-node-type)                                            | B3         |

### Client

| Add a…    | To write: files, routing, API calls, texts, accessibility, tests | Written by |
| --------- | ---------------------------------------------------------------- | ---------- |
| Screen    | TBD (route, layout, typed API client, loading and error states)  | F1         |
| Component | TBD (shared components, styles, accessibility check)             | F2         |
| Text      | TBD (translation keys, both languages)                           | F2         |

### Server: add a workflow node type

A node type is an Action (`kind: 'trigger'`) or a REAction (`kind: 'reaction'`), declared by its Service. The contract: [`server/src/engine/contract.ts`](server/src/engine/contract.ts); why it looks like this: [ADR 0005](docs/adr/0005-workflow-engine-node-contract.md); where it sits: [Server internals](docs/architecture/README.md#server-internals).

The commit touches only `server/src/services/<service>/`, its tests and, for a new Service, one line of `server/src/services/index.ts`. Nothing under `server/src/engine/` changes: if it seems to need to, ask the engine owner first.

1. **New Service only:** create `server/src/services/<service>/index.ts` declaring it, and add it to the list of [`server/src/services/index.ts`](server/src/services/index.ts):

   ```ts
   // Discord: post messages and watch channels for the user's account.
   import type { ServiceDefinition } from '../../engine/contract.ts';
   import { sendMessage } from './send_message.ts';

   export const discord: ServiceDefinition = {
     id: 'discord', // lowercase; prefix of its node type ids
     name: 'Discord', // a brand name, not translated
     description: { en: 'Chat platform', fr: 'Plateforme de discussion' },
     auth: { kind: 'oauth2' }, // { kind: 'none' } for a Service without an account
     origins: ['https://discord.com'], // the only hosts ctx.fetch reaches
     nodes: [sendMessage],
   };
   ```

2. Create `server/src/services/<service>/<name>.ts`, starting with a comment saying what it does:

   ```ts
   // REAction that posts a message in a Discord channel.
   import type { ReactionType } from '../../engine/contract.ts';

   export const sendMessage: ReactionType = {
     kind: 'reaction',
     name: 'send_message', // node type id: discord.send_message
     label: { en: 'Send a message', fr: 'Envoyer un message' },
     description: { en: 'Post a message in a channel', fr: 'Publie un message dans un salon' },
     params: {
       channel: {
         type: 'string',
         required: true,
         label: { en: 'Channel', fr: 'Salon' },
         description: { en: 'Channel id', fr: 'Identifiant du salon' },
       },
       message: {
         type: 'string',
         required: true,
         label: { en: 'Message', fr: 'Message' },
         description: { en: 'Text to post', fr: 'Texte à publier' },
       },
     },
     outputs: {
       message_id: { type: 'string', label: { en: 'Message id', fr: 'Identifiant du message' } },
     },
     run: async (ctx, params) => {
       // A substituted value is data: encode it, so it can never change the path
       const channel = encodeURIComponent(String(params.channel));
       const response = await ctx.fetch(
         `https://discord.com/api/v10/channels/${channel}/messages`,
         {
           method: 'POST',
           headers: { 'content-type': 'application/json' },
           body: JSON.stringify({ content: params.message }),
           signal: ctx.signal,
         },
       );
       // A refusal (401, 403, 429…) fails the step instead of returning an empty output
       if (!response.ok) throw new Error(`Discord answered ${response.status}`);
       const posted = (await response.json()) as { id?: unknown };
       if (typeof posted.id !== 'string') throw new Error('Discord answered without a message id');
       return { message_id: posted.id }; // every declared output, optional ones excepted
     },
   };
   ```

   An Action has `kind: 'trigger'` and `poll(ctx, params, cursor)` instead of `run`. With `cursor` null it returns **no event**, only a cursor marking "now". Otherwise it returns the events after `cursor`, each with an id unique for this trigger and its outputs, and the next cursor.

   Optional, both kinds: `choices` and `default` on a parameter the builder should offer as a list; `optional: true` on an output the Service sometimes leaves out; `validate(params)` for a check types cannot express (a date in the future), returning one problem per parameter with a message in both languages.

3. Add the node to its Service's `nodes`.
4. Test it in `server/test/` with a fake `ctx.fetch`: `run` returns every declared output and throws on a refusal; `poll` returns no event when `cursor` is null.
5. Run `npm run check`. The registry stops the server and names the declaration when it is wrong (a name not lowercase or used twice, a text missing in one language, an origin that is not `https://host`, a default outside its choices); the linter refuses an import leaving the Service's folder, except `engine/contract.ts`.

Rules the engine relies on:

| Rule                                                                    | Why                                                              |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Return every declared output (optional ones excepted), and only those   | Later nodes were accepted at save on that declaration            |
| Keys are flat: `file_name`, not an object `file` with a `name`          | Key paths are one level deep (`{{ node_2.file_name }}`)          |
| Throw when the Service refuses (`!response.ok`) or answers unexpectedly | The step fails visibly instead of passing empty values on        |
| Encode every parameter put in a URL (`encodeURIComponent`)              | A substituted value must never change the path or the host       |
| Call the Service through `ctx.fetch`, with `ctx.signal`                 | Only declared origins, credentials added; the timeout applies    |
| Pass `ctx.idempotencyKey` when the Service accepts one                  | A retried step must not post or create twice                     |
| Never read the database, the workflow or other nodes                    | The node gets its parameters and returns values, nothing else    |
| Never log or return a token or a whole response                         | Third-party tokens never reach a client, a log or the repository |
