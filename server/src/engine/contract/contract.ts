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
  /**
   * Value the builder puts in the field first, and the executor uses when a stored workflow lacks the parameter; of
   * `type`, and one of `choices` when they are set.
   */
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
  /**
   * Calls the webhook the provider gave when the owner connected (OAuth2Settings.webhook), with `query` added to its
   * URL. The URL holds a secret, so the node never sees it.
   */
  webhook(init: RequestInit, query?: Readonly<Record<string, string>>): Promise<Response>;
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

/** The parameters a node type declares, by name. */
export type Params = Readonly<Record<string, ParamSpec>>;
/** The keys a node type publishes, by name. */
export type Outputs = Readonly<Record<string, OutputSpec>>;

type ValueOf<T extends ValueType> = T extends 'string'
  ? string
  : T extends 'number'
    ? number
    : boolean;

/**
 * The parameter values a node receives, typed from its declaration: a required parameter, or one with a default the
 * executor fills in, is always there.
 */
export type ParamsOf<P extends Params> = {
  readonly [K in keyof P]: P[K] extends { required: true } | { default: Value }
    ? ValueOf<P[K]['type']>
    : ValueOf<P[K]['type']> | undefined;
};

/** The values a node returns, typed from its declaration: every output, optional ones may be left out. */
export type OutputsOf<O extends Outputs> = {
  [K in keyof O as O[K] extends { optional: true } ? never : K]: ValueOf<O[K]['type']>;
} & {
  [K in keyof O as O[K] extends { optional: true } ? K : never]?: ValueOf<O[K]['type']>;
};

interface NodeTypeBase<P extends Params, O extends Outputs> {
  /** Lowercase, unique in its Service; the node type id is `<service id>.<name>`, e.g. `discord.send_message`. */
  name: string;
  label: Text;
  description: Text;
  params: P;
  outputs: O;
  /**
   * Optional check beyond types and choices (e.g. a date in the future), run at save on the parameters that hold
   * constants; a parameter holding a key path is known only at run time and is left out.
   */
  validate?(params: Partial<ParamsOf<P>>): ParamProblem[];
}

/** One occurrence of an Action. Its key is unique within the workflow's trigger: it starts at most one run. */
export interface ActionEvent<O extends Outputs = Outputs> {
  key: string;
  /** Every declared output, optional ones excepted. */
  outputs: OutputsOf<O>;
}

/** An Action: the hook runner polls it, with no client open. Declare one with `defineAction`. */
export interface ActionType<
  P extends Params = Params,
  O extends Outputs = Outputs,
> extends NodeTypeBase<P, O> {
  /** Returns the events after `cursor` and the next cursor; with `cursor` null, no event (first poll, workflow-model.md). */
  poll(
    ctx: NodeContext,
    params: ParamsOf<P>,
    cursor: string | null,
  ): Promise<{ events: ActionEvent<O>[]; cursor: string }>;
}

/** A REAction: the executor runs it with its parameters already substituted. Declare one with `defineReaction`. */
export interface ReactionType<
  P extends Params = Params,
  O extends Outputs = Outputs,
> extends NodeTypeBase<P, O> {
  /** Does the side effect and returns every declared output, optional ones excepted; throws when the Service refuses. */
  run(ctx: ReactionContext, params: ParamsOf<P>): Promise<OutputsOf<O>>;
}

/** Declares an Action; `poll` gets its parameters and returns its outputs typed from `params` and `outputs`. */
export function defineAction<const P extends Params, const O extends Outputs>(
  action: ActionType<P, O>,
): ActionType {
  return action;
}

/** Declares a REAction; `run` gets its parameters and returns its outputs typed from `params` and `outputs`. */
export function defineReaction<const P extends Params, const O extends Outputs>(
  reaction: ReactionType<P, O>,
): ReactionType {
  return reaction;
}

/** How the user connects their account; the flow and the token lifecycle: docs/architecture/auth.md, "Service accounts". */
export type ServiceAuth = { kind: 'none' } | OAuth2Settings;

/**
 * The provider's public OAuth 2.0 endpoints (RFC 6749) and the scopes the nodes need. The app's client id and secret are
 * not here: they come from the server's environment (src/config.ts), which a Service never reads.
 */
export interface OAuth2Settings {
  kind: 'oauth2';
  /** The consent page the user is sent to, e.g. `https://github.com/login/oauth/authorize`. */
  authorizeUrl: string;
  /** Where the server exchanges the code and refreshes the token. */
  tokenUrl: string;
  /** RFC 7009 revocation endpoint, if the provider has one: disconnecting also revokes the token there. */
  revokeUrl?: string;
  /** Only what the nodes need: the user reads them on the consent page. */
  scopes: readonly string[];
  /**
   * How the app proves itself at the token endpoint (RFC 6749 §2.3.1): HTTP Basic by default, which every provider must
   * accept; `body` for one that only reads `client_id` and `client_secret` from the form.
   */
  clientAuth?: 'basic' | 'body';
  /**
   * For a provider whose token answer also holds a webhook (`webhook.url`): the URL must start with `urlPrefix`, is
   * stored sealed like a token, and is reached by `ctx.webhook` only.
   */
  webhook?: { urlPrefix: string };
}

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
  actions: readonly ActionType[];
  reactions: readonly ReactionType[];
}
