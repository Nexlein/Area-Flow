// Runs one waiting run: its steps in order, then one branch of its condition; the first failure stops it.
// Rules: docs/architecture/workflow-model.md ("Our decisions", "Failure semantics"); flow: docs/architecture/README.md.
import type {
  ActionType,
  Found,
  Outputs,
  Params,
  ReactionType,
  Registry,
  ServiceDefinition,
  Value,
} from '../contract/index.ts';
import {
  NODE_TIMEOUT_MS,
  noCredentials,
  NotConnectedError,
  serviceFetch,
  serviceWebhook,
  TimeoutError,
  withDeadline,
  type Credentials,
  type Webhooks,
} from './context.ts';
import { evaluate, substitute, type NodeInstance, type Workflow } from '../workflow/index.ts';
import type { QueuedRun, RunFailure, RunRecorder } from './record.ts';

/** Longest error message kept: enough to understand a failure, too short to hold a whole response. */
const MAX_MESSAGE = 300;

export type Resolution =
  | { ok: true; action: Found<ActionType>; reactions: ReadonlyMap<string, Found<ReactionType>> }
  | { ok: false; failure: RunFailure };

/**
 * Finds every node of a stored workflow in the registry, each of the kind its slot holds, with its required
 * parameters. A workflow saved against an older registry fails here as `workflow_outdated`.
 */
export function resolveWorkflow(registry: Registry, document: Workflow): Resolution {
  const outdated = (node: string, message: string): Resolution => ({
    ok: false,
    failure: { code: 'workflow_outdated', node, message },
  });

  const action = registry.action(document.trigger.type);
  if (!action)
    return outdated('trigger', `${document.trigger.type} is not an Action the server offers`);
  const missing = missingParam(document.trigger, action.node.params);
  if (missing) return outdated('trigger', `parameter ${missing} is required`);

  const reactions = new Map<string, Found<ReactionType>>();
  for (const node of reactionsOf(document)) {
    const reaction = registry.reaction(node.type);
    if (!reaction) return outdated(node.id, `${node.type} is not a REAction the server offers`);
    const absent = missingParam(node, reaction.node.params);
    if (absent) return outdated(node.id, `parameter ${absent} is required`);
    reactions.set(node.id, reaction);
  }
  return { ok: true, action, reactions };
}

/** Every reaction of the workflow: the steps, then both branches. */
export function reactionsOf(document: Workflow): NodeInstance[] {
  return [
    ...document.steps,
    ...(document.condition?.then ?? []),
    ...(document.condition?.else ?? []),
  ];
}

function missingParam(node: NodeInstance, specs: Params): string | undefined {
  return Object.entries(specs).find(
    ([name, spec]) =>
      spec.required && spec.default === undefined && !Object.hasOwn(node.params, name),
  )?.[0];
}

/** Text PostgreSQL can store: no NUL character, no lone surrogate. */
export function isStorableText(text: string): boolean {
  return text.isWellFormed() && !text.includes('\0');
}

/** `text` made storable: each NUL character and lone surrogate becomes U+FFFD. */
export function storableText(text: string): string {
  return text.toWellFormed().replaceAll('\0', '\uFFFD');
}

/**
 * What a node returned or published, checked against its declaration: every output but the optional ones, of its type,
 * and nothing else. Later nodes were accepted at save on that declaration. Returns the problem, or null.
 */
export function checkOutputs(declared: Outputs, returned: unknown): string | null {
  if (typeof returned !== 'object' || returned === null || Array.isArray(returned)) {
    return 'returned no outputs object';
  }
  for (const [key, value] of Object.entries(returned)) {
    if (!Object.hasOwn(declared, key)) return `output ${key} is not declared`;
    const type = declared[key]?.type;
    if (typeof value !== type || (type === 'number' && !Number.isFinite(value))) {
      return `output ${key} is not a ${type}`;
    }
    if (typeof value === 'string' && !isStorableText(value)) {
      return `output ${key} holds a NUL character or a lone surrogate`;
    }
  }
  for (const [key, spec] of Object.entries(declared)) {
    if (!spec.optional && !Object.hasOwn(returned, key)) return `output ${key} is missing`;
  }
  return null;
}

export interface ExecuteOptions {
  registry: Registry;
  store: RunRecorder;
  timeoutMs?: number;
  /** The owner's token for each OAuth2 Service a node calls; left out, those nodes fail as `not_connected`. */
  credentials?: Credentials;
  /** The owner's webhook for each Service that has one; left out, those nodes fail as `not_connected`. */
  webhooks?: Webhooks;
}

/** The webhook lookup a node's `ctx.webhook` uses: only for a Service whose connection gives one. */
export function webhookFor(
  webhooks: Webhooks,
  workflowId: string,
  service: ServiceDefinition,
): (() => Promise<string>) | undefined {
  return service.auth.kind === 'oauth2' && service.auth.webhook
    ? () => webhooks(workflowId, service)
    : undefined;
}

/** The token lookup a node's `ctx.fetch` uses: only for a Service the user connects an account on. */
export function authorizeFor(
  credentials: Credentials,
  workflowId: string,
  service: ServiceDefinition,
): (() => Promise<string>) | undefined {
  return service.auth.kind === 'oauth2' ? () => credentials(workflowId, service) : undefined;
}

/** The store refused a write during a run; `failureSaved` tells whether the run could still be failed as `interrupted`. */
export class RunNotSavedError extends Error {
  readonly failureSaved: boolean;

  constructor(failureSaved: boolean, cause: unknown) {
    super(cause instanceof Error ? cause.message : 'the store refused a write', { cause });
    this.name = 'RunNotSavedError';
    this.failureSaved = failureSaved;
  }
}

/**
 * Runs `run` to its end and records each step; returns why it failed, or null when it succeeded. When the store
 * refuses a write, it still tries to fail the run as `interrupted` at the node it was on, then throws a
 * `RunNotSavedError` holding the store's error and whether that failure was saved.
 */
export async function executeRun(
  run: QueuedRun,
  options: ExecuteOptions,
): Promise<RunFailure | null> {
  const at = { node: 'trigger' };
  try {
    return await runToEnd(run, options, at);
  } catch (error) {
    const failure: RunFailure = {
      code: 'interrupted',
      node: at.node,
      message: 'the server could not save this run',
    };
    const failureSaved = await options.store.finishRun(run.id, failure).then(
      () => true,
      () => false,
    );
    throw new RunNotSavedError(failureSaved, error);
  }
}

async function runToEnd(
  run: QueuedRun,
  {
    registry,
    store,
    timeoutMs = NODE_TIMEOUT_MS,
    credentials = noCredentials,
    webhooks = noCredentials,
  }: ExecuteOptions,
  at: { node: string },
): Promise<RunFailure | null> {
  const resolved = resolveWorkflow(registry, run.document);
  if (!resolved.ok) {
    await store.finishRun(run.id, resolved.failure);
    await store.disableWorkflow(run.workflowId, 'workflow_outdated');
    return resolved.failure;
  }

  const values = new Map<string, Readonly<Record<string, Value>>>([['trigger', run.trigger]]);

  const runStep = async (node: NodeInstance): Promise<RunFailure | null> => {
    // resolveWorkflow found every reaction of the document
    const { service, node: reaction } = resolved.reactions.get(node.id)!;
    const logs: string[] = [];
    const fail = async (code: RunFailure['code'], message: string): Promise<RunFailure> => {
      await store.finishStep(run.id, node.id, { status: 'failed', error: message, logs });
      return { code, node: node.id, message };
    };

    at.node = node.id;
    await store.startStep(run.id, node.id);
    const params = substitute(node.params, reaction.params, values);
    if (!params.ok) {
      return params.code === 'missing_value'
        ? fail('missing_value', `no value for {{ ${params.ref.node}.${params.ref.key} }}`)
        : fail('workflow_outdated', `parameter ${params.param} holds a malformed key path`);
    }

    const signal = AbortSignal.timeout(timeoutMs);
    let outputs: unknown;
    try {
      const ctx = {
        fetch: serviceFetch(
          service.origins,
          signal,
          authorizeFor(credentials, run.workflowId, service),
        ),
        webhook: serviceWebhook(
          service.origins,
          signal,
          webhookFor(webhooks, run.workflowId, service),
        ),
        signal,
        log: (message: string) => logs.push(storableText(String(message).slice(0, MAX_MESSAGE))),
        idempotencyKey: `${run.id}:${node.id}`,
      };
      outputs = await withDeadline(reaction.run(ctx, params.params), signal);
    } catch (error) {
      return fail(codeOf(error), messageOf(error));
    }

    const problem = checkOutputs(reaction.outputs, outputs);
    if (problem) return fail('invalid_output', problem);
    const published = outputs as Record<string, Value>;
    await store.finishStep(run.id, node.id, { status: 'succeeded', outputs: published, logs });
    values.set(node.id, published);
    return null;
  };

  const runChain = async (nodes: readonly NodeInstance[]): Promise<RunFailure | null> => {
    for (const node of nodes) {
      const failure = await runStep(node);
      if (failure) return failure;
    }
    return null;
  };

  let failure = await runChain(run.document.steps);
  const condition = run.document.condition;
  if (!failure && condition) {
    const decided = evaluate(condition, values);
    failure = decided.ok
      ? await runChain(condition[decided.branch])
      : {
          code: 'missing_value',
          node: 'condition',
          message: `no value for {{ ${decided.ref.node}.${decided.ref.key} }}`,
        };
  }

  await store.finishRun(run.id, failure);
  return failure;
}

function codeOf(error: unknown): RunFailure['code'] {
  if (error instanceof TimeoutError) return 'node_timeout';
  if (error instanceof NotConnectedError) return 'not_connected';
  return 'node_failed';
}

/** A node's own message, cut short: nodes never put a token in it (workflow-model.md, "Node types"). */
function messageOf(error: unknown): string {
  const message = error instanceof Error ? error.message : 'the node failed';
  return storableText(message.slice(0, MAX_MESSAGE)) || 'the node failed';
}
