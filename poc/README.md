# Stack proof of concept

A throwaway slice of the product on the proposed stack ([ADR 0001](../docs/adr/0001-backend-fastify.md) to [0004](../docs/adr/0004-access-layer-prisma.md)): one workflow, built on the web, run by the server with no client open. It shows the stack covers the core of the subject without much code. It is not the product: this folder is never merged into `dev`.

## Run it

```bash
docker compose up --build
```

| What        | Where                            |
| ----------- | -------------------------------- |
| Web client  | http://localhost:8081            |
| API catalog | http://localhost:8080/about.json |
| OpenAPI UI  | http://localhost:8080/docs       |
| PostgreSQL  | `127.0.0.1:55440`, user `area`   |

Port taken? `SERVER_PORT=8180 WEB_PORT=8181 docker compose up --build`. Reset the data: `docker compose down -v`.

Server tests (no database needed): `cd server && npm ci && npm test`.

## What it shows

| Subject requirement                                  | In the POC                                                                                                              | Code                                                                    |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Clients never hard-code the catalogue (`about.json`) | The web form is built from `GET /about.json`, itself built from the node registry                                       | [`nodes.ts`](server/src/nodes.ts), [`App.tsx`](web/src/App.tsx)         |
| Data between nodes with key paths                    | `{{ trigger.tick }}`, `{{ node_1.line }}`; one-pass text replacement, nothing evaluated, missing value becomes `""`     | [`template.ts`](server/src/template.ts)                                 |
| Undeclared keys rejected at save                     | `POST /workflows` answers 400 with every error and its field path; the web shows each under its field                   | [`validate.ts`](server/src/validate.ts)                                 |
| Hooks run with no client and never repeat an event   | A 2 s loop polls each enabled trigger; the `hook_state` primary key `(workflow, occurrence)` lets one insert win        | [`hook.ts`](server/src/hook.ts)                                         |
| At least four reaction nodes possible                | One row per node, no maximum in the model ("Add a step")                                                                | [`schema.prisma`](server/prisma/schema.prisma)                          |
| OpenAPI description, browsable, errors included      | Generated from the same JSON schemas that validate requests and serialize responses; a test checks every route is in it | [`app.ts`](server/src/app.ts), [`poc.test.ts`](server/test/poc.test.ts) |
| Third-party tokens never reach a client or a log     | The Discord webhook URL is a `secret` parameter: shown as `********`, checked against Discord's URL format              | [`app.ts`](server/src/app.ts)                                           |
| Docker Compose                                       | PostgreSQL, server (migrations applied at start), web (nginx)                                                           | [`compose.yaml`](compose.yaml)                                          |

## Demo script

1. Open the web client. Name `Demo`, trigger every `5` seconds, message `Hello {{ trigger.subject }}`, save: both errors appear under their fields.
2. Set `10` seconds. Clear the message, type `Tick ` and click the `trigger.tick` chip. Add a step, type `Previous: ` and click `node_1.line`. Save.
3. Within 10 seconds a run appears on the right, with both lines: the second one reuses the first one's output.
4. Restart the server (`docker compose restart server`): runs continue, no tick appears twice (`select occurrence_id, count(*) from runs group by 1`).
5. Untick Enabled: runs stop. Open `/docs` to show the contract.
6. Optional: add a Discord step with a real channel webhook URL; the message arrives in the channel and the URL never comes back to the browser.

## Left out on purpose

| Left out                              | Why it is safe to leave for now                                                                                              |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Accounts, OIDC, OAuth2                | Probe 4 of the back-end spike covered JWT with `jose`; one implicit user here                                                |
| Conditions, i18n, accessibility audit | Product work, not a stack risk                                                                                               |
| Android client                        | Probe F6 built the Capacitor 8 APK ([runs](../docs/plan/spikes/frontend/runs.md))                                            |
| Exactly-once runs                     | The occurrence is claimed before the run: a crash in between loses that run (at most once)                                   |
| Application database role             | The POC connects as the database owner; [ADR 0003](../docs/adr/0003-persistence-postgresql.md) asks for a non-superuser role |
