# Additional features selection

**Status:** Proposed on 2026-12-07, team to confirm: 8 features, D = 12, reduced from 14 features and D = 27 with the MVP rework ([why](README.md#changes-since-the-plan)); owners and learning rationale to be filled by the team. Chosen at Plan, revisable once at MVP, then frozen. Catalogue: [`../subject/FEATURES.md`](../subject/FEATURES.md) · one-line overview: [`features-overview.md`](features-overview.md) · rules: [subject](../subject/SUBJECT.md#additional-features) · tracking: [`../features/README.md`](../features/README.md).

Our rules: **D ≥ 8** (M = 4) with some margin, in case one is not finished · features spread fairly between members · features that shape the architecture are built in from the start rather than retrofitted.

## Selection

| Id          | Difficulty | Owner | Weakness it targets (learning rationale) | Real need in our product                                                                                      | Depends on                                       | MVP progress (task)                   |
| ----------- | ---------- | ----- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------- |
| ENG-ADR     | 1          |       |                                          | Every member defends the decisions orally; the stack choices are already recorded as ADRs                     | ADRs on the workflow engine and the hooks        | Engine ADR (B3), hooks ADR (B4)       |
| ENG-EXT     | 2          |       |                                          | Four people add Services, Actions and REActions in parallel without touching the engine                       | The node type interface (B3)                     | Interface, then two Services (S2, H1) |
| SEC-CRYPTO  | 2          |       |                                          | We store third-party tokens that act for users unattended                                                     | OAuth2 token storage                             | Encrypted tokens (S1)                 |
| SYS-SECRETS | 1          |       |                                          | OAuth client secrets and the token key must never reach the repository, an image or a log                     | Docker Compose                                   | `.env.example`, clean logs (A3)       |
| SEC-DEPS    | 1          |       |                                          | A TypeScript stack pulls many npm packages into the server and both clients                                   | CI; Dependabot alerts and CodeQL already on      | Final                                 |
| SYS-HEALTH  | 1          |       |                                          | With a database, a hook runner and several providers, say which one is down                                   | The hook runner (B4)                             | Final                                 |
| ENG-RETRY   | 2          |       |                                          | Third-party APIs fail transiently, and a retried REAction must not post or create twice                       | Run recording and failure semantics (H2)         | Final                                 |
| SEC-AUTH    | 2          |       |                                          | We build local and OIDC login on web and mobile: the callback and the login form are the first attack surface | Local and OIDC login; a rate-limiting dependency | Final (needs OIDC and mobile login)   |

**Total D:** 12 / 8 (ENG 5, SYS 2, SEC 5). MVP target: ⅓ of 12 = 4 points advanced; the plan advances 6 (ENG-ADR, ENG-EXT, SEC-CRYPTO, SYS-SECRETS); reached at the MVP: [progress](../features/README.md#progress).

How the selected features build on the common base and on each other. Solid arrow: builds on. Dashed arrow: relies on another selected feature.

```mermaid
flowchart LR
  subgraph Base[Common base]
    IFACE[Node interface]
    FMT[Workflow format]
    EXEC[Executor]
    RUNS[Run recording]
    LOGIN[Local and OIDC login]
    TOKENS[OAuth2 token storage]
    SUBS[Subscriptions]
    CI[CI]
    COMPOSE[Docker Compose]
  end
  EXT[ENG-EXT] --> IFACE
  ADR[ENG-ADR] --> FMT
  RETRY[ENG-RETRY] --> RUNS & EXEC
  HEALTH[SYS-HEALTH] --> EXEC
  SECRETS[SYS-SECRETS] --> COMPOSE
  DEPS[SEC-DEPS] --> CI
  CRYPTO[SEC-CRYPTO] --> TOKENS
  AUTH[SEC-AUTH] --> LOGIN
  SECRETS -. holds the key of .-> CRYPTO
  classDef eng stroke:#0075ca,stroke-width:2px
  classDef sys stroke:#1a7f37,stroke-width:2px
  classDef sec stroke:#d73a4a,stroke-width:2px
  class EXT,ADR,RETRY eng
  class HEALTH,SECRETS sys
  class DEPS,CRYPTO,AUTH sec
```

Border color: blue ENG, green SYS, red SEC.

## First OAuth2 Service

GitHub, chosen on 2026-12-14 in #116 (task S2); the team confirms it in the pull request that closes #116. Code: [`server/src/services/github/`](../../server/src/services/github/).

| Point    | Choice                                                                                                                                                                        | Why                                                                                                                          |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Service  | GitHub, as an OAuth App                                                                                                                                                       | Our repository is on GitHub, so every member has an account; an app is registered in minutes, with no review by the provider |
| Nodes    | Action `github.new_issue` (someone opens an issue), REActions `github.create_issue` (open one, e.g. a weekly reminder from the Timer) and `github.comment_issue` (answer one) | All on the same repositories                                                                                                 |
| Scope    | `public_repo`                                                                                                                                                                 | The narrowest scope that writes to a repository; the nodes then work on public repositories only                             |
| SEC-SSRF | Not selected                                                                                                                                                                  | The nodes call `https://api.github.com` only: no address the user types                                                      |

| Option rejected for this project | Why                                                                                                                                       |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `repo` scope                     | Full access to every private repository of the user, for two issue nodes                                                                  |
| GitHub App                       | Fine-grained permissions (issues only, private repositories too), but it acts only where installed: an installation step S1 does not have |

| Cost or limit                                                                                                                                                | How we survive it                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Disconnecting deletes our tokens ([auth](../architecture/auth.md#service-accounts)), but the app stays authorized on GitHub: GitHub has no RFC 7009 endpoint | The user revokes it in [GitHub's settings](https://github.com/settings/applications); `DELETE /applications/{client_id}/grant` could do it |
| Public repositories only; a private one answers 404                                                                                                          | The error names it; a GitHub App at the Final if users need private repositories                                                           |
| GitHub takes no idempotency key: a retried `create_issue` could open the issue twice                                                                         | ENG-RETRY, at the Final                                                                                                                    |
| More than 100 new issues and pull requests in one minute: the oldest are not seen                                                                            | —                                                                                                                                          |

- Fact: the token endpoint takes `client_id` and `client_secret` as parameters and supports PKCE (S256 only); an expiring user token comes with a refresh token, and apps registered from 2027-01-05 support only expiring tokens. Source: [Authorizing OAuth apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps).
- Fact: token revocation is `DELETE /applications/{client_id}/token` or `/grant`, with the app's credentials. Source: [OAuth authorizations API](https://docs.github.com/en/rest/apps/oauth-applications).
- Fact: GitHub answers `404 Not Found`, not `403 Forbidden`, "to avoid confirming the existence of private repositories". Source: [Troubleshooting the REST API](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api).
- Fact: GitHub prefers GitHub Apps to OAuth apps, for fine-grained permissions and per-repository installation. Source: [Differences between GitHub Apps and OAuth apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/differences-between-github-apps-and-oauth-apps).

## Considered, not selected

| Id            | Why not                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------- |
| AI-NODE       | ENG and SYS first; needs a model provider account and a cost budget                                                       |
| AI-EVAL       | Requires AI-NODE                                                                                                          |
| AI-GUARD      | ENG and SYS first; its value comes with a model in the loop                                                               |
| AI-MULTIMODAL | ENG and SYS first; no Service of ours produces audio or images yet                                                        |
| AI-PROMPT     | ENG and SYS first; no prompt exists without an AI node                                                                    |
| AI-REVIEW     | ENG and SYS first; suspending runs is a large engine change on top of ENG-ASYNC and ENG-RETRY                             |
| SYS-K8S       | Docker Compose covers the subject; a cluster adds infrastructure the MVP does not need                                    |
| SEC-GDPR      | Export and deletion only make sense once the data model is stable; candidate for the Final                                |
| SEC-SSRF      | Needed only if a Service calls an address the user types (RSS, HTTP request); selected at once if we pick such a Service  |
| SEC-THREAT    | Difficulty 3 and models the finished product; candidate for the Final                                                     |
| ENG-ASYNC     | Dropped at the MVP rework: a separate worker and a queue dependency; the in-process hook runner covers the subject        |
| ENG-ADMIN     | Dropped at the MVP rework: an admin role and screens no MVP user needs                                                    |
| ENG-TEMPLATES | Dropped at the MVP rework: difficulty 3 on a workflow format that is not stable yet                                       |
| SYS-OBS       | Dropped at the MVP rework: difficulty 3 and two new services (Prometheus, Grafana); the run history covers the first need |
| SYS-BACKUP    | Dropped at the MVP rework: a candidate for the Final once the data model is stable                                        |
| SYS-RELEASE   | Dropped at the MVP rework: needs a registry and a deploy target nobody has chosen                                         |

## Harder than estimated

Tell the local manager while the selection can still change.

| Date | Feature | What made it harder | Manager told on |
| ---- | ------- | ------------------- | --------------- |

## Revision at MVP

The last allowed change: date, change, evidence, cost.
