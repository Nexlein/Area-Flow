# Service discovery (`about.json`)

The server exposes the Services, Actions and REActions (identifiers, descriptions, parameters) so clients never hard-code the catalogue. Schema is ours: documented, versionable, consistent with the clients (subject).

| Question                                                                                         | Answer                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| URL, method, authentication                                                                      | `GET /about.json`, public: the catalogue holds no user data, and the Services page may show it before login                                                                                                                                                                                          |
| Schema version: where exposed, policy on change                                                  | `version` in the body, now `1`. Bumped on any change a client could break on (a field renamed, removed or retyped); adding a Service, a node, a parameter or an output never bumps it (ENG-EXT)                                                                                                      |
| Per Service: id, name, description, OAuth2 needed                                                | `id`, `name` (a brand, not translated), `description` in `en` and `fr`, `auth`: `none` or `oauth2` (connect an account first)                                                                                                                                                                        |
| Per Action / REAction: id, description, parameters (type, required, constraints), published keys | Listed apart in `actions` and `reactions`, as a Service declares them. Each: `id` (`<service>.<name>`, the `type` a workflow node holds), `label`, `description`, `params` in declaration order, `outputs` with `optional` always set                                                                |
| Built from the registered nodes (no second list), and the test that checks the clients offer it  | Built once at startup from the registry by `describeServices` ([`about.ts`](../../server/src/api/about.ts)); `poll`, `run`, `validate` and the origins never leave the server. Tested by [`about.test.ts`](../../server/test/about.test.ts); the clients read it, never a list of their own (S3, W2) |

The schema is `About` in [`about.ts`](../../server/src/api/about.ts), also in the [OpenAPI description](../../server/openapi.json).

```jsonc
{
  "version": 1,
  "services": [
    {
      "id": "ntfy",
      "name": "ntfy",
      "description": {
        "en": "Push notifications to your phone",
        "fr": "Notifications sur votre téléphone",
      },
      "auth": "none", // "oauth2": the user connects an account before using these nodes
      "actions": [],
      "reactions": [
        {
          "id": "ntfy.send_notification", // the `type` of a workflow node using it
          "label": { "en": "Send a notification", "fr": "Envoyer une notification" },
          "description": { "en": "…", "fr": "…" },
          "params": {
            // in the order the builder shows them
            "topic": {
              "type": "string",
              "required": true,
              "label": { "en": "Topic", "fr": "Sujet" },
              "description": { "en": "…", "fr": "…" },
              // also, when declared: "choices": [{ "value", "label" }], "default"
            },
          },
          "outputs": {
            // what later nodes reference as {{ node_<n>.message_id }}
            "message_id": {
              "type": "string",
              "label": { "en": "Notification id", "fr": "…" },
              "optional": false,
            },
          },
        },
      ],
    },
  ],
}
```
