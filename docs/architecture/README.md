# Architecture

**Status:** to design once the stack is chosen ([`../plan/`](../plan/README.md)); first version due at the MVP. Applies to every file of this folder.

## Components

Boundaries fixed by the subject; what runs in each box is decided in the ADRs.

```mermaid
flowchart LR
  subgraph compose [Docker Compose]
    S[Application server<br/>business logic, engine, hooks]
    DB[(Persistence)]
    W[Web client<br/>builder]
  end
  A[Android client<br/>monitoring] -->|HTTP, OpenAPI| S
  W -->|HTTP, OpenAPI| S
  S --> DB
  S <-->|Actions, REActions| X[Third-party Services]
  S -->|OIDC login| I[Identity provider]
```

## API contract

The OpenAPI description is the contract between client and server members.

| Question                                                  | Answer                                                                                                                                                                                                                                                             |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Written first (contract-first) or generated from the code | Generated from the route schemas, which also validate requests ([ADR 0001](../adr/0001-backend-fastify.md), proposed)                                                                                                                                              |
| Served at, with its browsable interface                   | `/docs` (UI) and `/docs/json`, public; committed as [`server/openapi.json`](../../server/openapi.json) for client generation                                                                                                                                       |
| Test that fails when code and description disagree        | `server/test/openapi.test.ts`: the committed file equals the generated one; every operation documents a success, 500, and 401 when protected. Responses are serialized by the same schemas, and an `HttpError` whose status the route does not declare answers 500 |
| Error format shared by every endpoint                     | `ApiError` `{ code, message, fields? }` ([`errors.ts`](../../server/src/api/errors.ts)): clients translate `code`; `fields` maps a field path to the rule it broke                                                                                                 |

## Documents

| Document                                       | Covers                                                                 |
| ---------------------------------------------- | ---------------------------------------------------------------------- |
| [`workflow-model.md`](workflow-model.md)       | Nodes, validation at save, key paths, run lifecycle, failure semantics |
| [`persistence-model.md`](persistence-model.md) | Entities, relations, data structures, retention                        |
| [`auth.md`](auth.md)                           | Local accounts, OIDC login, identity linking, OAuth2, token lifecycle  |
| [`hooks.md`](hooks.md)                         | Action detection, event identity and deduplication, scheduling         |
| [`service-discovery.md`](service-discovery.md) | `about.json` schema and versioning                                     |
