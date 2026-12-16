# How to contribute

Developer setup, git flow, and how to extend the product. Running the product: [`README.md`](README.md).

## 1. Setup

Needs Git, Node.js 26 and Docker Compose v2. [mise](https://mise.jdx.dev) installs the tools of `mise.toml` (Node 26, exact versions of gitleaks, actionlint and shellcheck); without gitleaks, the pre-commit hook falls back to a short regex list.

```bash
git clone git@github.com:Nexlein/Area-Flow.git && cd Area-Flow
mise install   # optional
npm install    # repo tooling and the workspaces; points git at the hooks in .husky/
cp -n .env.example .env     # Compose refuses to start without it; .env is gitignored; -n keeps an existing one
node -e "const fs=require('node:fs'),t=fs.readFileSync('.env','utf8'),k='TOKEN_ENCRYPTION_KEY='+require('node:crypto').randomBytes(32).toString('base64');if(!/^TOKEN_ENCRYPTION_KEY=./m.test(t))fs.writeFileSync('.env',/^TOKEN_ENCRYPTION_KEY=$/m.test(t)?t.replace(/^TOKEN_ENCRYPTION_KEY=$/m,k):t+'\n'+k+'\n')"   # any shell: writes your key of the Service tokens only if .env has none, so tokens already sealed stay readable
docker compose up --build   # server on http://localhost:8080, PostgreSQL, Mailpit inbox on http://localhost:8025
```

| Workspace | Folder    | Commands (from the root)                                                                                                                                                                          |
| --------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server    | `server/` | `npm start -w server` (needs the variables of `.env.example`) · `npm run check -w server` (lint, typecheck, tests)                                                                                |
| Client    | `client/` | `npm run dev -w client` (web, http://localhost:5173) · `npm run dev:mobile -w client` · `npm run check -w client` (lint, typecheck, tests, build) · `npm run apk -w client` (debug APK in Docker) |

The client is one Solid codebase with two entry points ([ADR 0002](docs/adr/0002-frontend-solid-capacitor.md)): code in `src/shared/` serves both, `src/web/` and `src/mobile/` only their own app. The Android project is generated inside the Docker build by `cap add android` and never committed, so the repository stays TypeScript only; the APK lands in `client/build/apk/` and needs no local JDK or Android SDK.

```mermaid
flowchart LR
  SH[src/shared] --> WEB[src/web<br/>index.html] -->|vite build| DW[dist/web<br/>served page]
  SH --> MOB[src/mobile<br/>mobile/index.html] -->|vite build --mode mobile| DM[dist/mobile]
  DM -->|Docker: cap add android, Gradle| APK[build/apk<br/>area-flow-debug.apk]
```

Settings come from the environment only, never from a committed file: every variable, with a description and a placeholder, is in [`.env.example`](.env.example) (Compose and the server) and [`client/.env.example`](client/.env.example) (Vite). The server refuses to start without a valid value ([`config.ts`](server/src/config.ts)); Compose sets them from `.env`. A new variable goes into its `.env.example` in the same PR, with its description; an OAuth2 app is also listed in the server's `environment` in `compose.yaml` as `OAUTH_<SERVICE>_CLIENT_ID: ${OAUTH_<SERVICE>_CLIENT_ID:-}`: without one, the server stops at startup and names it, and the other containers still start. Logs are scrubbed of tokens, passwords and keys ([`server/src/logger.ts`](server/src/logger.ts)); log a secret's host or name, never its value, all the same.

| OAuth2 Service | Register its app                                                                   | Callback URL (`WEB_URL` + `services/<id>/callback`) | In `.env`                                                |
| -------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------- |
| GitHub         | [New OAuth App](https://github.com/settings/applications/new)                      | `http://localhost:5173/services/github/callback`    | `OAUTH_GITHUB_CLIENT_ID`, `OAUTH_GITHUB_CLIENT_SECRET`   |
| Discord        | [New application](https://discord.com/developers/applications), OAuth2 → Redirects | `http://localhost:5173/services/discord/callback`   | `OAUTH_DISCORD_CLIENT_ID`, `OAUTH_DISCORD_CLIENT_SECRET` |

The callback must match `WEB_URL` exactly: with another `WEB_URL`, register that address. Each member registers their own app, or the team shares one: its secret never goes in the repository, an issue or a chat log.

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

| Add a…             | To write: files, interface, registration, published keys, tests                                                                                                                        | Written by |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Endpoint           | [Server: add an endpoint](#server-add-an-endpoint)                                                                                                                                     | B2         |
| Table or column    | [Server: add a table or column](#server-add-a-table-or-column); [test database](#server-test-against-postgresql)                                                                       | B1         |
| Service            | [Server: add a workflow node type](#server-add-a-workflow-node-type), steps 1 and 5; OAuth2 settings: [auth: Service accounts](docs/architecture/auth.md#service-accounts)             | B3         |
| Action             | [Server: add a workflow node type](#server-add-a-workflow-node-type), `defineAction`; polled every 60 s with its cursor, 30 s deadline ([hooks](docs/architecture/hooks.md#decisions)) | B3, B4     |
| REAction           | [Server: add a workflow node type](#server-add-a-workflow-node-type), `defineReaction`; retries: TBD (ENG-RETRY)                                                                       | B3, B4     |
| Workflow node type | [Server: add a workflow node type](#server-add-a-workflow-node-type)                                                                                                                   | B3         |

#### Server: add a table or column

The tables and why: [`docs/architecture/persistence-model.md`](docs/architecture/persistence-model.md).

1. Edit [`server/prisma/schema.prisma`](server/prisma/schema.prisma). A new id is `String @id @default(dbgenerated("uuidv7()")) @db.Uuid`; a relation to a user or a workflow ends in `onDelete: Cascade`. A new column on an existing table is optional or has a default, so rows already stored stay valid.
2. `npm install` regenerates the client (or `npm exec -w server -- prisma generate`).
3. Write the migration from the difference with `dev`, no database needed:
   ```bash
   git show origin/dev:server/prisma/schema.prisma > /tmp/before.prisma
   cd server && npx prisma migrate diff --from-schema /tmp/before.prisma \
     --to-schema prisma/schema.prisma --script -o prisma/migrations/<YYYYMMDDHHmmss>_<what>/migration.sql
   ```
   Add a first line `-- <purpose>.` to the file.
4. `docker compose up --build`: the `migrate` service applies it before the server starts.
5. Update the table of `persistence-model.md`.

Two slices changing the schema at once: never edit a migration already on `dev`. If `dev` gained a migration after yours was written, merge `dev`, delete your migration folder and write it again with step 3, so it comes after theirs and contains only your change.

#### Server: test against PostgreSQL

A test that needs the database reads `TEST_DATABASE_URL` and skips itself when it is unset (`describe(name, { skip })`, as in [`server/test/engine-store.test.ts`](server/test/engine-store.test.ts)). CI runs a PostgreSQL service, migrates it and sets the variable. Without it, `npm run check` (and so pre-push) never tests the store, and its summary does not count the suite as skipped: only CI does. The engine reads every workflow and run of the database, so `engine-store.test.ts` empties the tables before each test: keep the database tests in that one file, which runs its tests one at a time. Locally:

```bash
docker run --rm -d --name area-test-db -p 5433:5432 -e POSTGRES_USER=area \
  -e POSTGRES_PASSWORD=local-only -e POSTGRES_DB=area_test postgres:18.7-alpine
DATABASE_URL=postgres://area:local-only@localhost:5433/area_test npm exec -w server -- prisma migrate deploy
TEST_DATABASE_URL=postgres://area:local-only@localhost:5433/area_test npm test -w server
```

#### Server: add an endpoint

Copy [`server/src/api/me.ts`](server/src/api/me.ts).

1. One file per domain in `server/src/api/`, exporting `xxxRoutes(app)`; call it in `server/src/app.ts`.
2. Use `app.withTypeProvider<TypeBoxTypeProvider>()` and describe `params`, `querystring`, `body` and every `response` with TypeBox: the same schema validates, types the handler and writes the OpenAPI.
3. Routes are protected by default; read the caller with `sessionOf(request)`. Only a route anyone may call sets `config: { public: true }`. Every route is limited per client address; a public route that checks a secret (a password, a token) also sets `rateLimit: AUTH_LIMIT` of `limits.ts`.
4. To fail, `throw new HttpError(status, 'CODE', 'message')` and declare the status with `...errorResponses(status)`; an undeclared status answers 500. 400, 401, 429 and 500 are declared for you.
5. Test with `app.inject()`: the success and each error, in `server/test/`.
6. `npm run openapi -w server` and commit `server/openapi.json`; the test fails until you do.

A request outside its schema is refused with `VALIDATION_FAILED`: an unknown field is never dropped, so what is stored is what the client sent. The validator still coerces a query string or a path parameter; a body value that may be of several types is declared with one `type` list, as in [`format.ts`](server/src/engine/workflow/format.ts), so it keeps its type.

```ts
app.get(
  '/workflows/:id',
  {
    schema: {
      params: Type.Object({ id: Type.String() }),
      response: { 200: Workflow, ...errorResponses(404) },
    },
  },
  async (request) => {
    const workflow = await findWorkflow(sessionOf(request).userId, request.params.id);
    if (!workflow) throw new HttpError(404, 'WORKFLOW_NOT_FOUND', 'No such workflow');
    return workflow;
  },
);
```

#### Server: add a workflow node type

A node type is an Action (`defineAction`, listed in the Service's `actions`) or a REAction (`defineReaction`, listed in its `reactions`). The contract: [`server/src/engine/contract/contract.ts`](server/src/engine/contract/contract.ts); the rules it follows: [`workflow-model.md`](docs/architecture/workflow-model.md#node-types); why it looks like this: [ADR 0005](docs/adr/0005-workflow-engine-node-contract.md).

The commit touches only `server/src/services/<service>/`, its tests and, for a new Service, `server/src/services/index.ts`. Nothing under `server/src/engine/` changes: if it seems to need to, ask the engine owner first. The example is a shortened form of ntfy, push notifications with no account, so it runs with no OAuth2 setup; the shipped one is [`server/src/services/ntfy/`](server/src/services/ntfy/).

1. Create the folder `server/src/services/<service>/`. A Service is a folder of files, with no subfolder; a test checks it.
2. Create `server/src/services/<service>/<name>.ts`, starting with a comment saying what it does:

   ```ts
   // REAction that sends a push notification to an ntfy topic.
   import { defineReaction } from '../../engine/contract/index.ts';

   // defineReaction types `params` and the returned outputs from the declaration: `params.topik` does not compile
   export const sendNotification = defineReaction({
     name: 'send_notification', // node type id: ntfy.send_notification
     label: { en: 'Send a notification', fr: 'Envoyer une notification' },
     description: {
       en: 'Push a message to the phones subscribed to a topic',
       fr: 'Envoie un message aux téléphones abonnés à un sujet',
     },
     params: {
       topic: {
         type: 'string',
         required: true,
         label: { en: 'Topic', fr: 'Sujet' },
         description: { en: 'Letters, digits, - and _', fr: 'Lettres, chiffres, - et _' },
       },
       message: {
         type: 'string',
         required: true,
         label: { en: 'Message', fr: 'Message' },
         description: { en: 'Text of the notification', fr: 'Texte de la notification' },
       },
     },
     outputs: {
       message_id: {
         type: 'string',
         label: { en: 'Notification id', fr: 'Identifiant de la notification' },
       },
     },
     // Checked at save when the topic is a constant; the code goes to the client, which translates it
     validate: (params) =>
       typeof params.topic === 'string' && !/^[-\w]{1,64}$/.test(params.topic)
         ? [{ param: 'topic', code: 'invalid_topic' }]
         : [],
     run: async (ctx, params) => {
       // A substituted value is data: encode it, so it can never change the path
       const topic = encodeURIComponent(params.topic);
       const response = await ctx.fetch(`https://ntfy.sh/${topic}`, {
         method: 'POST',
         body: params.message,
         signal: ctx.signal,
       });
       // A refusal (400, 429…) fails the step instead of returning an empty output
       if (!response.ok) throw new Error(`ntfy answered ${response.status}`);
       const sent = (await response.json()) as { id?: unknown };
       if (typeof sent.id !== 'string') throw new Error('ntfy answered without a message id');
       return { message_id: sent.id }; // every declared output, optional ones excepted
     },
   });
   ```

   An Action uses `defineAction` and has `poll(ctx, params, cursor)` instead of `run`: it returns the events after `cursor`, each with a `key` unique for this trigger, and the next cursor; with `cursor` null it returns no event ([first poll](docs/architecture/workflow-model.md#our-decisions)).

   A code of your own from `validate` needs its sentence in both languages in the client (`saveErrors.ts`, `WorkflowList.tsx`), or the user reads the general one.

   Optional: `choices` and `default` on a parameter the builder offers as a list; `optional: true` on an output the Service sometimes leaves out.

3. **New Service only:** declare it in `server/src/services/<service>/index.ts`:

   ```ts
   // ntfy: push notifications to phones, no account needed.
   import type { ServiceDefinition } from '../../engine/contract/index.ts';
   import { sendNotification } from './send_notification.ts';

   export const ntfy: ServiceDefinition = {
     id: 'ntfy', // lowercase; prefix of its node type ids
     name: 'ntfy', // a brand name, not translated
     description: {
       en: 'Push notifications to your phone',
       fr: 'Notifications sur votre téléphone',
     },
     auth: { kind: 'none' }, // { kind: 'oauth2', ... } for a Service the user connects (docs/architecture/auth.md)
     origins: ['https://ntfy.sh'], // the only hosts ctx.fetch reaches
     actions: [],
     reactions: [sendNotification],
   };
   ```

   For an existing Service, add the node to its `actions` or `reactions`.

4. Test it in `server/test/` with a fake `fetch` (`mock.method(globalThis, 'fetch', …)`, as in [`context.test.ts`](server/test/context.test.ts)): `run` returns every declared output and throws on a refusal; `poll` returns no event when `cursor` is null; `validate` returns its code. To see it inside a workflow, run it through `executeRun` or the engine's `tick()`, as [`executor.test.ts`](server/test/executor.test.ts) and [`hooks.test.ts`](server/test/hooks.test.ts) do with the test-only Service of [`fixtures/test-service.ts`](server/test/fixtures/test-service.ts).
5. **New Service only:** add an import and an entry to the list in [`server/src/services/index.ts`](server/src/services/index.ts).
6. Run `npm run check`. The registry stops the server and names a wrong declaration (a name not lowercase or used twice, a text missing in one language, an origin that is not `https://host`, wrong choices or default); the linter refuses an import leaving the Service's folder (the contract excepted), a database client and `process.env`.

The node then appears in `GET /about.json` with no other change ([service discovery](docs/architecture/service-discovery.md)), and the builder offers it.

What a node must do, and why: [`workflow-model.md`, Node types](docs/architecture/workflow-model.md#node-types).

### Client

| Add a…    | To write: files, routing, API calls, texts, accessibility, tests | Written by |
| --------- | ---------------------------------------------------------------- | ---------- |
| Screen    | [Add a screen](#add-a-screen)                                    | F1         |
| Layout    | [Pick a layout](#pick-a-layout)                                  | F2         |
| Component | [Add a component](#add-a-component)                              | F2         |
| Icon      | [Add an icon](#add-an-icon)                                      | F2         |
| Text      | [Add a text](#add-a-text)                                        | F2         |

#### Add a screen

A screen is one file in `client/src/web/screens/` and one line in the route table. Copy [`Me.tsx`](client/src/web/screens/Me.tsx): it is protected, calls the server and shows the shared loading and error states.

```mermaid
flowchart LR
  R[routes.tsx] -->|public| L[Login]
  R -->|guard: logged in?| G[ProtectedRoute]
  G -->|no| L
  G -->|yes| S[Your screen]
  S -->|Resource load| C["call(api.GET(...))"]
  C -->|typed by| O[(server/openapi.json)]
  C -->|Bearer token| SRV[Server]
  SRV -->|401| X[session ends, guard goes to login]
```

| Piece                                  | What it does for you                                                                                                                                     |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web/routes.tsx`                       | The route table. Under `ProtectedRoute`, a screen needs a session; a screen outside it (login) is public. The guard is a convenience: the server decides |
| `shared/api/client.ts`                 | `api.GET('/path')`, `api.POST(...)`: paths, parameters and bodies are checked against the OpenAPI, and the bearer token is added                         |
| `call(...)`                            | Turns a request into its data, or throws one `ApiRequestError` (`status`, `code`, `fields`), whether the server answered an error or the network failed  |
| `<Resource load={...}>{(data) => ...}` | Loading text, the translated error with a "Try again" button, then your content with the data: the same on every screen                                  |
| `shared/session/session.ts`            | `session.isLoggedIn()`, `start(token)`, `end()`. A 401 from the server ends the session, which sends the user to login                                   |
| `Page`                                 | The screen frame ([Add a component](#add-a-component)); focus moves to it on each route change                                                           |

1. Write `client/src/web/screens/Name.tsx`, wrapped in the layout that fits it ([Pick a layout](#pick-a-layout)), which gives it its title. Read data with `<Resource load={() => call(api.GET('/path'))}>`; send data with `await call(api.POST('/path', { body }))` inside a `Form`'s `onSubmit` ([Add a component](#add-a-component)), reading each field with `fieldText(event.currentTarget, 'name')`. [`Login.tsx`](client/src/web/screens/Login.tsx) is the form to copy; a result that replaces the pressed button takes focus (`Outcome` in [`accountParts.tsx`](client/src/web/screens/accountParts.tsx)). To leave the app for another site, such as a provider's consent page ([`Services.tsx`](client/src/web/screens/Services.tsx)), call `leaveTo(url)` of [`shared/navigation.ts`](client/src/shared/navigation.ts): it opens https addresses only, and a test replaces it with `vi.mock`.
2. Register it in `routes.tsx`, under `ProtectedRoute` unless anyone may open it.
3. Texts: a `name.*` area in `en.ts` and `fr.ts` ([Add a text](#add-a-text)). A server error needs no text of yours: `error.<code>` already words it; a code that deserves its own sentence is added to `KNOWN_CODES` in `shared/api/errors.ts` with its `error.*` texts. On a form, keep the caught error in a signal (`createSubmit` in `accountParts.tsx` does it) and pass `errors={toFormErrors(failure(), t, { codes, fields, fieldFallback })}` (`shared/api/formErrors.ts`): each rule the server reports in `fields` (`format`, `minLength`…) shows on its field with your text, a code of your screen (`codes`) above the form, any other code its `error.*` text. Built at render, so the texts follow a language switch. The server's `message` is English, for developers, and is never shown; the rules stay on the server, the client only words them.
4. Test it in `client/test/name.test.tsx`: script the server with `stubServer` from `test/support/server.ts` (the typed client really runs), open the route, and assert the loading, success and failure states and the accessibility check. [`routes.test.tsx`](client/test/routes.test.tsx) shows each.

**The contract.** `client/src/shared/api/schema.d.ts` is generated from `server/openapi.json` and committed. When the server's contract changes, `npm run api:check -w client` (part of `npm run check` and CI) fails; run `npm run api:types -w client`, then fix what no longer compiles. A client call to a removed path, a renamed field or a wrong body fails the typecheck, never production. Never edit `schema.d.ts` by hand.

**Calling the server.** The client calls `/api/...` on its own origin (no CORS, the token never leaves it): `npm run dev` forwards it to `http://localhost:8080` with the prefix removed (`API_PROXY_TARGET` changes the target), and the production proxy will do the same. The Android client's configurable server address will set `VITE_API_URL`.

**Session.** The token is the one the server issues ([`auth.md`](docs/architecture/auth.md#sessions)), kept in `localStorage`. The account screens get it: `/register`, `/confirm` (the emailed link, confirmed on a press so a mail scanner opening it spends nothing) and `/login`. Logout forgets it on the device at once, then asks the server to revoke it without waiting, so a hung network never keeps anyone logged in. To try a protected screen locally, register with any address and open the link from Mailpit (http://localhost:8025).

#### Pick a layout

A screen picks one layout and puts its content inside; it never writes its own header, margins or column width. The three layouts are in `client/src/web/layout/`, and `/layout` shows each one as a real screen you can resize (open it with the dev server running).

```mermaid
flowchart TB
  Shell["Shell (every screen): skip link"] --> H["SiteHeader: banner, language, logout"]
  Shell --> L["The layout your screen picked"]
  Shell --> F["SiteFooter: content info"]
  L --> C["CenteredLayout: card around Page narrow"]
  L --> LI["ListLayout: Page wide, action, toolbar"]
  L --> S["SidebarLayout: SideNav (nav) beside Page wide (main)"]
```

| Layout           | Use it for                       | You give it                                                          | It wraps your content in                                                    |
| ---------------- | -------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `CenteredLayout` | Login, account: a short form     | `title`                                                              | One narrow column in a card, centred when the window has room               |
| `ListLayout`     | Workflows, runs: a list or table | `title`, `action` (the one main button), `toolbar` (search, filters) | A wide column: the action on the title's row, the toolbar above the content |
| `SidebarLayout`  | The logged-in app, with sections | `title`, `navLabel`, `items` (`href`, `label`), optional `action`    | Navigation beside the content; its links wrap above the content when narrow |

1. Pick the row of the table that matches the screen, and use it where the screen used `Page`: `<ListLayout title={t('workflows.title')} action={<Button>…</Button>}>…</ListLayout>`. A page that fits none of them (long text) keeps `<Page>`, which every layout is made of.
2. One layout per screen, never nested. The header and the footer come from `Shell`: a layout never adds a second one, so a screen has exactly one banner, one `main` and one footer.
3. Every text you pass (`title`, `navLabel`, `label`) is already translated ([Add a text](#add-a-text)). `navLabel` names the navigation for screen readers, so it must differ from any other navigation on the screen.
4. Only the variables of [`theme.css`](client/src/shared/ui/theme.css) size a layout (`--page-narrow`, `--page-default`, `--page-wide`, `--sidebar-width`). A layout is fluid: it takes the width it is given (a `max-width`, and for the sidebar a container query), so the `/layout` previews, real screens in frames you can resize, show it at a phone's width as at a desktop's. A new layout goes in `client/src/web/layout/`, with a sample screen in `LayoutDemos.tsx` and a line in `LayoutGallery.tsx`, so it is previewed and tested like the others.
5. Test the screen with `expectAccessible(container, { page: true })`: it checks the landmarks. [`layout.test.tsx`](client/test/layout.test.tsx) shows the skip link and the keyboard order.

#### Add a component

Shared components live in `client/src/shared/ui/`, so the Android client can reuse them; the web client uses them today. The [component gallery](client/src/web/screens/ComponentGallery.tsx) shows each one in use: copy from it.

| Component                  | Use it for                                                                        | Accessibility it gives you                                                                                                                                                                                                                                                                             |
| -------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Page`                     | Every screen, with its translated `title`                                         | The `main` landmark, the screen's one `h1`, the browser tab title                                                                                                                                                                                                                                      |
| `Form`                     | Every form: an async `onSubmit` that calls the API and sets the server's `errors` | Busy until `onSubmit` settles, so no double submission; no reload; a field's error on the field alone; above the form, in the summary "Fix the following to continue", the errors about the whole form and those whose field has no input in it; the first invalid field takes focus, else the summary |
| `TextField`, `SelectField` | One value: `label`, `hint`, `required`, `name` (unique in its Form)               | Label, hint and error read with the control; inside a `Form`, the error for its `name` shows on it                                                                                                                                                                                                     |
| `Toggle`                   | On or off: `checked`, `onChange`                                                  | A switch operable with the keyboard; it moves only once `checked` follows, so a refused change shows                                                                                                                                                                                                   |
| `Button`                   | An action: `variant` `primary` (one per screen), `secondary` or `danger`          | Never submits unless `type="submit"`; `busy` keeps focus and ignores presses                                                                                                                                                                                                                           |
| `Alert`                    | A message: `tone` `info`, `success`, `warning` or `error`                         | Its kind read aloud and shown by an icon, not only by colour; only errors interrupt                                                                                                                                                                                                                    |
| `Icon`                     | A drawing by name: `<Icon name="trash" />` ([Add an icon](#add-an-icon))          | Hidden from screen readers; with `label`, named for an icon-only button                                                                                                                                                                                                                                |
| `LanguageSwitcher`         | The language picker                                                               | Each language in its own name and `lang`                                                                                                                                                                                                                                                               |

1. Extend a component with a prop before adding a new one. A new one starts from a native element (`button`, `input`, `select`, `dialog`): keyboard and screen reader support come with it.
2. Write `client/src/shared/ui/Name.tsx` and `Name.module.css`. Colours, spacing, type, shape and motion come only from the variables of [`theme.css`](client/src/shared/ui/theme.css); a new colour gets its contrast pair in `client/test/theme.test.ts`.
3. Texts the component shows by itself, not passed by the screen, are `ui.*` keys ([Add a text](#add-a-text)).
4. Test it in `client/test/ui/name.test.tsx`: find elements by role and accessible name, drive them with `userEvent`, keyboard included, and end with `await expectAccessible(container)`.
5. Show it in the gallery, so reviewers see it.

`npm run check` then runs ESLint with `jsx-a11y-x` (strict) and Vitest with axe-core (WCAG 2.2 A and AA) on every component test. jsdom has no layout, so axe skips contrast there; `theme.test.ts` checks the colour tokens instead.

#### Add an icon

Icons live in one list, [`client/src/shared/ui/icons.ts`](client/src/shared/ui/icons.ts): a name and the SVG paths of its drawing on a 20×20 grid, strokes only. The `Icon` component, the `IconName` type and the `/icons` gallery all read that list, so a new entry shows everywhere and a wrong name fails the typecheck.

| Use                               | Write                                                | Why                                                                                                            |
| --------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| An icon beside a text             | `<Icon name="trash" />` then the text                | Hidden from screen readers: the text already says it                                                           |
| An icon alone in a button or link | `<Icon name="trash" label={t('workflow.delete')} />` | The translated `label` is the control's accessible name; without it the button is mute                         |
| A different size                  | `--icon-size: 2rem` on the icon's parent             | Size and colour (the text colour) come from [`theme.css`](client/src/shared/ui/theme.css), never from the icon |

1. Add the entry to `icons.ts`, named by what it shows (`x-circle`), not by where it is used (`error`), in alphabetical order. Draw it ourselves or copy from a source whose licence allows it, and say where in the file's comment: no icon library is installed.
2. Draw on the 20×20 grid with strokes only (the component sets width 2, round caps and joins, no fill), so every icon looks like one set.
3. Nothing else to write: the gallery lists it and the tests cover it. Open `/icons` to check the drawing at 32 px.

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
