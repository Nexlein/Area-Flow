// Runs one waiting run: its steps in order, then one branch of its condition; the first failure stops it.
// Rules: docs/architecture/workflow-model.md ("Our decisions", "Failure semantics"); flow: docs/architecture/README.md.
import type { ActionType, Outputs, Params, ReactionType, Value } from './contract.ts';
import { evaluate } from './condition.ts';
import { NODE_TIMEOUT_MS, serviceFetch, TimeoutError, withDeadline } from './context.ts';
import type { NodeInstance, Workflow } from './format.ts';
import type { Found, Registry } from './registry.ts';
import type { QueuedRun, RunFailure, RunRecorder } from './store.ts';
import { substitute } from './substitute.ts';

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
}

/** Runs `run` to its end and records each step; returns why it failed, or null when it succeeded. */
export async function executeRun(
  run: QueuedRun,
  { registry, store, timeoutMs = NODE_TIMEOUT_MS }: ExecuteOptions,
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
        fetch: serviceFetch(service.origins, signal),
        signal,
        log: (message: string) => logs.push(String(message).slice(0, MAX_MESSAGE)),
        idempotencyKey: `${run.id}:${node.id}`,
      };
      outputs = await withDeadline(reaction.run(ctx, params.params), signal);
    } catch (error) {
      return fail(error instanceof TimeoutError ? 'node_timeout' : 'node_failed', messageOf(error));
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

/** A node's own message, cut short: nodes never put a token in it (workflow-model.md, "Node types"). */
function messageOf(error: unknown): string {
  const message = error instanceof Error ? error.message : 'the node failed';
  return message.slice(0, MAX_MESSAGE) || 'the node failed';
}
