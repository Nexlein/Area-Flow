// Serves about.json: the Services, Actions and REActions the server offers, built from the registry alone.
// Shape and versioning: docs/architecture/service-discovery.md.
import type { FastifyInstance } from 'fastify';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { Type, type Static } from 'typebox';
import type { ActionType, ReactionType } from '../engine/contract.ts';
import type { Registry } from '../engine/registry.ts';

const Text = Type.Object({ en: Type.String(), fr: Type.String() }, { additionalProperties: false });
const Value = Type.Union([Type.String(), Type.Number(), Type.Boolean()]);
const ValueType = Type.Enum(['string', 'number', 'boolean']);

const Param = Type.Object({
  type: ValueType,
  required: Type.Boolean(),
  label: Text,
  description: Text,
  choices: Type.Optional(Type.Array(Type.Object({ value: Value, label: Text }))),
  default: Type.Optional(Value),
});

const Output = Type.Object({ type: ValueType, label: Text, optional: Type.Boolean() });

const Node = Type.Object({
  /** `<service id>.<name>`: the `type` a workflow node holds. */
  id: Type.String(),
  label: Text,
  description: Text,
  /** In declaration order: the order the builder shows them. */
  params: Type.Record(Type.String(), Param),
  outputs: Type.Record(Type.String(), Output),
});

/** Bump `version` on any change a client could break on; adding a Service or a node never changes it. */
export const About = Type.Object({
  version: Type.Literal(1),
  services: Type.Array(
    Type.Object({
      id: Type.String(),
      name: Type.String(),
      description: Text,
      /** `oauth2`: the user connects an account before using its nodes. */
      auth: Type.Enum(['none', 'oauth2']),
      actions: Type.Array(Node),
      reactions: Type.Array(Node),
    }),
  ),
});
export type About = Static<typeof About>;

/** The declarations without what only the server needs: `poll`, `run`, `validate` and the origins. */
export function describeServices(registry: Registry): About {
  return {
    version: 1,
    services: registry.services().map((service) => {
      const describe = (node: ActionType | ReactionType) => ({
        id: `${service.id}.${node.name}`,
        label: node.label,
        description: node.description,
        params: Object.fromEntries(
          Object.entries(node.params).map(([key, param]) => [
            key,
            {
              type: param.type,
              required: param.required,
              label: param.label,
              description: param.description,
              ...(param.choices && {
                choices: param.choices.map(({ value, label }) => ({ value, label })),
              }),
              ...(param.default !== undefined && { default: param.default }),
            },
          ]),
        ),
        outputs: Object.fromEntries(
          Object.entries(node.outputs).map(([key, output]) => [
            key,
            { type: output.type, label: output.label, optional: output.optional ?? false },
          ]),
        ),
      });
      return {
        id: service.id,
        name: service.name,
        description: service.description,
        auth: service.auth.kind,
        actions: service.actions.map(describe),
        reactions: service.reactions.map(describe),
      };
    }),
  };
}

export function aboutRoutes(fastify: FastifyInstance, registry: Registry): void {
  const app = fastify.withTypeProvider<TypeBoxTypeProvider>();
  // Built once: the registry is fixed at startup
  const about = describeServices(registry);

  app.get(
    '/about.json',
    {
      config: { public: true },
      schema: {
        tags: ['about'],
        summary: 'The Services, Actions and REActions the server offers',
        response: { 200: About },
      },
    },
    () => about,
  );
}
