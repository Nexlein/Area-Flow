// The contract between the engine and the Services: what a Service, an Action and a REAction declare and receive.
// Services import this file only; the engine never imports a Service.

/** The value types a parameter or a published key may hold. */
export type ValueType = 'string' | 'number' | 'boolean';

export type Value = string | number | boolean;

/** One field the user fills in the builder. */
export interface ParamSpec {
  type: ValueType;
  required: boolean;
  description: string;
}

/** One value a node publishes for later nodes, referenced as `{{ <node id>.<key> }}`. */
export interface OutputSpec {
  type: ValueType;
  description: string;
}

/** What every node receives from the engine besides its parameters. */
export interface NodeContext {
  /**
   * Calls the Service with the workflow owner's credentials added, refreshed when needed (#112).
   * The node never sees the token, so it cannot log or return it.
   */
  fetch(url: string, init?: RequestInit): Promise<Response>;
  /** Aborted when the engine's timeout for this call expires. */
  signal: AbortSignal;
  /** Written to the run record; never pass it a token. */
  log(message: string): void;
}

/** A REAction also gets a key that is the same on every retry of the same step, so the Service can refuse a duplicate. */
export interface ReactionContext extends NodeContext {
  /** `<run id>:<node id>`. */
  idempotencyKey: string;
}

interface NodeTypeBase {
  /** Lowercase, unique in its Service; the node type id is `<service id>.<name>`, e.g. `discord.send_message`. */
  name: string;
  description: string;
  params: Readonly<Record<string, ParamSpec>>;
  outputs: Readonly<Record<string, OutputSpec>>;
}

/** One occurrence of an Action. Its id is unique within the workflow's trigger: the database stores it once, so it starts one run. */
export interface TriggerEvent {
  id: string;
  /** Every key declared in `outputs`. */
  outputs: Record<string, Value>;
}

/** An Action: the hooks runner polls it, with no client open. */
export interface TriggerType extends NodeTypeBase {
  kind: 'trigger';
  /** Returns the events after `cursor` (null on the first poll) and the cursor to store for the next poll. */
  poll(
    ctx: NodeContext,
    params: Record<string, Value>,
    cursor: string | null,
  ): Promise<{ events: TriggerEvent[]; cursor: string | null }>;
}

/** A REAction: the executor runs it with its parameters already substituted. */
export interface ReactionType extends NodeTypeBase {
  kind: 'reaction';
  /** Does the side effect and returns every key declared in `outputs`. */
  run(ctx: ReactionContext, params: Record<string, Value>): Promise<Record<string, Value>>;
}

export type NodeType = TriggerType | ReactionType;

/** How the user connects their account; the OAuth2 settings are defined with the OAuth2 flow (#112). */
export type ServiceAuth = { kind: 'none' } | { kind: 'oauth2' };

/** A Service and the Actions and REActions it offers: the unit `about.json` lists and an admin can disable. */
export interface ServiceDefinition {
  /** Lowercase, unique; the prefix of its node type ids. */
  id: string;
  name: string;
  description: string;
  auth: ServiceAuth;
  nodes: readonly NodeType[];
}
