// The hook loop and the run loop: they detect Actions and run workflows with no client open, in the server's process.
// Flow: "Life of an event" in docs/architecture/README.md; why polling: docs/adr/0006-hooks-in-process-polling.md.
import type { Registry } from '../contract/index.ts';
import {
  authorizeFor,
  checkOutputs,
  executeRun,
  isStorableText,
  NODE_TIMEOUT_MS,
  noCredentials,
  resolveWorkflow,
  RunNotSavedError,
  serviceFetch,
  serviceWebhook,
  webhookFor,
  withDeadline,
  type Credentials,
  type QueuedRun,
  type Webhooks,
} from '../run/index.ts';
import { substitute } from '../workflow/index.ts';
import type { EngineStore, PolledWorkflow } from './store.ts';

/** How often every enabled workflow's trigger is polled (ADR 0006). */
export const POLL_EVERY_MS = 60_000;

/** How long a seen occurrence is remembered (docs/architecture/persistence-model.md, retention). */
export const SEEN_KEPT_MS = 30 * 24 * 60 * 60 * 1000;

/** The two methods of the server's logger the engine uses; Fastify's `app.log` fits. */
export interface EngineLog {
  info(details: object, message: string): void;
  warn(details: object, message: string): void;
}

export interface EngineOptions {
  registry: Registry;
  store: EngineStore;
  log: EngineLog;
  pollEveryMs?: number;
  timeoutMs?: number;
  /** The owner's token for each OAuth2 Service; left out, their polls and steps fail as not connected. */
  credentials?: Credentials;
  /** The owner's webhook for each Service that has one; left out, those nodes fail as not connected. */
  webhooks?: Webhooks;
}

export interface Engine {
  /** Fails the runs a previous stop interrupted, then polls now and every `pollEveryMs`, and runs what waits apart. */
  start(): Promise<void>;
  /** Stops scheduling and waits for the poll and the run in progress: a run is never cut by a clean stop. */
  stop(): Promise<void>;
  /** One poll of every enabled workflow, then every waiting run: what one period does. */
  tick(): Promise<void>;
}

export function createEngine({
  registry,
  store,
  log,
  pollEveryMs = POLL_EVERY_MS,
  timeoutMs = NODE_TIMEOUT_MS,
  credentials = noCredentials,
  webhooks = noCredentials,
}: EngineOptions): Engine {
  /** Set by stop() only: tick() before start() runs everything that waits. */
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  let polling: Promise<void> | null = null;
  let draining: Promise<void> | null = null;
  let wokenWhileDraining = false;

  /** Polls one workflow's trigger and records its new events with the next cursor, all at once. */
  async function pollWorkflow(workflow: PolledWorkflow): Promise<void> {
    const { id, document } = workflow;
    const resolved = resolveWorkflow(registry, document);
    // Trigger parameters are constants: substituting against no value only fills the defaults
    const params = resolved.ok
      ? substitute(document.trigger.params, resolved.action.node.params, new Map())
      : null;
    if (!resolved.ok || !params?.ok) {
      await store.disableWorkflow(id, 'workflow_outdated');
      log.warn(
        { workflowId: id, ...(resolved.ok ? {} : resolved.failure) },
        'workflow disabled: out of step with the registry',
      );
      return;
    }
    const { service, node: action } = resolved.action;

    const cursor = await store.cursor(id);
    const signal = AbortSignal.timeout(timeoutMs);
    const ctx = {
      fetch: serviceFetch(service.origins, signal, authorizeFor(credentials, id, service)),
      webhook: serviceWebhook(service.origins, signal, webhookFor(webhooks, id, service)),
      signal,
      log: (message: string) =>
        log.info({ workflowId: id, message: String(message).slice(0, 300) }, 'trigger log'),
    };
    const polled = await withDeadline(action.poll(ctx, params.params, cursor), signal);

    // First poll: whatever the Action returns, nothing before "now" starts a run (workflow-model.md)
    const events = (cursor === null ? [] : polled.events).filter((event) => {
      const problem = !event.key
        ? 'an event has no key'
        : !isStorableText(event.key)
          ? 'a key holds a NUL character or a lone surrogate'
          : checkOutputs(action.outputs, event.outputs);
      if (problem) log.warn({ workflowId: id, problem }, 'event skipped: against its declaration');
      return problem === null;
    });
    const recorded = await store.recordEvents(workflow, events, polled.cursor);
    if (recorded === null) log.info({ workflowId: id }, 'poll dropped: workflow changed during it');
  }

  async function poll(): Promise<void> {
    await store.forgetSeenBefore(new Date(Date.now() - SEEN_KEPT_MS));
    const workflows = await store.enabledWorkflows();
    // One slow or broken Service never holds the others back
    const results = await Promise.allSettled(workflows.map(pollWorkflow));
    results.forEach((result, i) => {
      if (result.status === 'rejected') {
        log.warn({ workflowId: workflows[i]?.id, reason: reasonOf(result.reason) }, 'poll failed');
      }
    });
  }

  /** Runs waiting runs one at a time until none waits; a wake-up during a drain makes it look again. */
  function drain(): Promise<void> {
    if (draining) {
      wokenWhileDraining = true;
      return draining;
    }
    // Stopped: nothing is taken. Not even started, so the loop below always awaits before it can end
    if (stopped) return Promise.resolve();
    draining = (async () => {
      try {
        do {
          wokenWhileDraining = false;
          for (
            let run = await store.takeWaitingRun();
            run;
            run = stopped ? null : await store.takeWaitingRun()
          ) {
            await runOne(run);
          }
        } while (wokenWhileDraining && !stopped);
      } catch (error) {
        log.warn({ reason: reasonOf(error) }, 'run loop failed');
      } finally {
        // In the same tick as the last look at `wokenWhileDraining`: a wake-up after it starts a new drain
        draining = null;
      }
    })();
    return draining;
  }

  async function runOne(run: QueuedRun): Promise<void> {
    try {
      const failure = await executeRun(run, {
        registry,
        store,
        timeoutMs,
        credentials,
        webhooks,
      });
      log.info(
        { runId: run.id, workflowId: run.workflowId, failure },
        failure ? 'run failed' : 'run succeeded',
      );
    } catch (error) {
      const saved = error instanceof RunNotSavedError && error.failureSaved;
      log.warn(
        { runId: run.id, workflowId: run.workflowId, reason: reasonOf(error) },
        saved
          ? 'run not saved: failed as interrupted'
          : 'run not saved: left running until the next start',
      );
    }
  }

  /** One poll round, never two at once: a call while one runs waits for that one. */
  function pollRound(): Promise<void> {
    polling ??= poll()
      .catch((error: unknown) => log.warn({ reason: reasonOf(error) }, 'poll round failed'))
      .finally(() => {
        polling = null;
      });
    return polling;
  }

  async function tick(): Promise<void> {
    await pollRound();
    await drain();
  }

  /**
   * A poll starts every period, however long the runs take: the next period is scheduled before this one works, and
   * the drain runs apart from the poll. A period that finds the previous poll still running joins it instead of
   * starting another.
   */
  function period(): void {
    if (stopped) return;
    timer = setTimeout(period, pollEveryMs);
    void pollRound().then(drain);
  }

  return {
    async start() {
      stopped = false;
      const interrupted = await store.failInterrupted();
      if (interrupted > 0)
        log.warn({ count: interrupted }, 'runs cut by the last stop marked failed');
      log.info({ pollEveryMs }, 'hook loop started');
      period();
    },
    async stop() {
      stopped = true;
      clearTimeout(timer);
      await polling;
      await draining;
    },
    tick,
  };
}

/** An error's name and message, cut short: never a whole response, which may hold a token. */
function reasonOf(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 300) : 'unknown error';
}
