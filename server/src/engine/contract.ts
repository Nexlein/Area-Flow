// The contract between the engine and the Services: what a Service, an Action and a REAction declare and receive.
// Services import this file only; the engine never imports a Service. The rules behind each field are stated once, in
// docs/architecture/workflow-model.md; comments here only point to them.

/** A Service id, node name, parameter, published key or node instance id: a lowercase letter, then lowercase letters, digits or `_`. */
export const NAME = /^[a-z][a-z0-9_]*$/;

/** The two languages of the clients (F2, #106); every text a user reads is given in both. */
export const LANGUAGES = ['en', 'fr'] as const;
export type Language = (typeof LANGUAGES)[number];
export type Text = Readonly<Record<Language, string>>;

/** The value types a parameter or a published key may hold. No null and no list: see ADR 0005. */
export type ValueType = 'string' | 'number' | 'boolean';

export type Value = string | number | boolean;

/** One field the user fills in the builder. */
export interface ParamSpec {
  type: ValueType;
  required: boolean;
  label: Text;
  description: Text;
  /** When set, the builder offers these values only, and save rejects any other. */
  choices?: readonly { value: Value; label: Text }[];
  /** Value the builder puts in the field first; of `type`, and one of `choices` when they are set. */
  default?: Value;
}

/** One value a node publishes for later nodes, referenced as `{{ <node id>.<key> }}`. */
export interface OutputSpec {
  type: ValueType;
  label: Text;
  /** The node may leave it out (an email without CC); see the missing-value rule in workflow-model.md. */
  optional?: boolean;
}

/**
 * A problem found by a node's own check of its parameters. It goes in the save error's `fields` (#127) as
 * `param → code`; clients translate the code, so it is stable, lowercase, e.g. `in_past`.
 */
export interface ParamProblem {
  param: string;
  code: string;
}

/** What every node receives from the engine besides its parameters. */
export interface NodeContext {
  /** Calls the node's Service with the owner's credentials; rules: workflow-model.md, "Node types". The node never sees the token. */
  fetch(url: string, init?: RequestInit): Promise<Response>;
  /** Aborted when the engine's timeout for this call expires. */
  signal: AbortSignal;
  /** Written to the run record; never pass it a token or a whole response. */
  log(message: string): void;
}

/** A REAction also gets a key that is the same on every retry of the same step, so the Service can refuse a duplicate. */
export interface ReactionContext extends NodeContext {
  /** `<run id>:<node id>`; a retry or a replay continues the same run, so it does not change. */
  idempotencyKey: string;
}

interface NodeTypeBase {
  /** Lowercase, unique in its Service; the node type id is `<service id>.<name>`, e.g. `discord.send_message`. */
  name: string;
  label: Text;
  description: Text;
  params: Readonly<Record<string, ParamSpec>>;
  outputs: Readonly<Record<string, OutputSpec>>;
  /**
   * Optional check beyond types and choices (e.g. a date in the future), run at save on the parameters that hold
   * constants; a parameter holding a key path is known only at run time and is left out.
   */
  validate?(params: Readonly<Record<string, Value>>): ParamProblem[];
}

/** One occurrence of an Action. Its id is unique within the workflow's trigger: it starts at most one run. */
export interface TriggerEvent {
  id: string;
  /** Every declared output, optional ones excepted. */
  outputs: Record<string, Value>;
}

/** An Action: the hook runner polls it, with no client open. */
export interface TriggerType extends NodeTypeBase {
  kind: 'trigger';
  /** Returns the events after `cursor` and the next cursor; with `cursor` null, no event (first poll, workflow-model.md). */
  poll(
    ctx: NodeContext,
    params: Readonly<Record<string, Value>>,
    cursor: string | null,
  ): Promise<{ events: TriggerEvent[]; cursor: string }>;
}

/** A REAction: the executor runs it with its parameters already substituted. */
export interface ReactionType extends NodeTypeBase {
  kind: 'reaction';
  /** Does the side effect and returns every declared output, optional ones excepted; throws when the Service refuses. */
  run(
    ctx: ReactionContext,
    params: Readonly<Record<string, Value>>,
  ): Promise<Record<string, Value>>;
}

export type NodeType = TriggerType | ReactionType;

/** How the user connects their account; the OAuth2 settings are defined with the OAuth2 flow (S1, #112). */
export type ServiceAuth = { kind: 'none' } | { kind: 'oauth2' };

/** A Service and the Actions and REActions it offers: the unit `about.json` lists. */
export interface ServiceDefinition {
  /** Lowercase, unique; the prefix of its node type ids. */
  id: string;
  /** A brand name, not translated. */
  name: string;
  description: Text;
  auth: ServiceAuth;
  /** The only origins `ctx.fetch` reaches, e.g. `https://discord.com`; empty for a Service that calls nothing. */
  origins: readonly string[];
  nodes: readonly NodeType[];
}
