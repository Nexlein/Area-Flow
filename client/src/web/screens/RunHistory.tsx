// The runs of one workflow, newest first: each shows how it ended, and opens to its steps with each one's status and error.
// The steps are loaded when a run is opened, so the list stays light however many runs there are.
import { A, useParams } from '@solidjs/router';
import { createSignal, For, Show, untrack } from 'solid-js';
import { api, call } from '../../shared/api/client.ts';
import { toRequestError, isKnownCode } from '../../shared/api/errors.ts';
import { Resource } from '../../shared/api/Resource.tsx';
import type { paths } from '../../shared/api/schema.d.ts';
import { useI18n, type MessageKey } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { ListLayout } from '../layout/ListLayout.tsx';
import styles from './RunHistory.module.css';

type RunPage =
  paths['/workflows/{id}/runs']['get']['responses'][200]['content']['application/json'];
type RunSummary = RunPage['runs'][number];
type RunDetail = paths['/runs/{id}']['get']['responses'][200]['content']['application/json'];

/** The workflow (for its name) and the newest runs, asked together. */
async function loadHistory(id: string) {
  const path = { params: { path: { id } } };
  const [workflow, runs] = await Promise.all([
    call(api.GET('/workflows/{id}', path)),
    call(api.GET('/workflows/{id}/runs', path)),
  ]);
  return { workflow, runs };
}

export function RunHistory() {
  const { t } = useI18n();
  const params = useParams<{ id: string }>();

  return (
    <ListLayout title={t('runs.title')}>
      <p>
        <A href="/workflows">{t('runs.back')}</A>
      </p>
      <Resource load={() => loadHistory(params.id)}>
        {({ workflow, runs }) => (
          <>
            <p>{t('runs.workflow', { name: workflow.name })}</p>
            <RunList workflowId={workflow.id} first={runs} />
          </>
        )}
      </Resource>
    </ListLayout>
  );
}

function RunList(props: { workflowId: string; first: RunPage }) {
  const { t } = useI18n();
  const [runs, setRuns] = createSignal(untrack(() => props.first.runs));
  const [next, setNext] = createSignal(untrack(() => props.first.next));
  const [busy, setBusy] = createSignal(false);
  const [failed, setFailed] = createSignal<string | null>(null);

  const more = async (): Promise<void> => {
    const before = next();
    if (before === null) return;
    setBusy(true);
    setFailed(null);
    try {
      const page = await call(
        api.GET('/workflows/{id}/runs', {
          params: { path: { id: props.workflowId }, query: { before } },
        }),
      );
      setRuns((shown) => [...shown, ...page.runs]);
      setNext(page.next);
    } catch (failure) {
      setFailed(toRequestError(failure).code);
    } finally {
      setBusy(false);
    }
  };

  // A code the client has no text for still gets a sentence, as on every screen
  const errorText = (code: string): string =>
    t(isKnownCode(code) ? (`error.${code}` satisfies MessageKey) : 'error.UNKNOWN');

  return (
    <Show when={runs().length > 0} fallback={<p>{t('runs.empty')}</p>}>
      <ul class={styles.list}>
        <For each={runs()}>
          {(run) => (
            <li>
              <RunItem run={run} />
            </li>
          )}
        </For>
      </ul>
      <Show when={failed()}>
        {(code) => (
          <Alert tone="error">
            <p>{errorText(code())}</p>
          </Alert>
        )}
      </Show>
      <Show when={next() !== null}>
        <Button variant="secondary" busy={busy()} onClick={() => void more()}>
          {t('runs.more')}
        </Button>
      </Show>
    </Show>
  );
}

function RunItem(props: { run: RunSummary }) {
  const { t, locale } = useI18n();
  // Loaded when first opened, then kept: closing and opening again asks nothing more
  const [opened, setOpened] = createSignal(false);
  const time = () => new Date(props.run.startedAt).toLocaleString(locale());

  return (
    <details
      class={styles.run}
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true);
      }}
    >
      <summary class={styles.summary}>
        <span class={styles.status} data-status={props.run.status}>
          {t(`runs.status.${props.run.status}`)}
        </span>
        <span>{t('runs.started', { time: time() })}</span>
      </summary>
      <Show when={props.run.failure}>
        {(failure) => (
          <p>
            {t(`runs.failure.${failure().code}`)}{' '}
            <Show when={failure().node}>
              {(node) => t('runs.failedAt', { node: nodeName(node(), t) })}
            </Show>
          </p>
        )}
      </Show>
      <Show when={opened()}>
        <Resource
          load={() => call(api.GET('/runs/{id}', { params: { path: { id: props.run.id } } }))}
        >
          {(detail) => <Steps run={detail} />}
        </Resource>
      </Show>
      <Show when={!opened()}>
        <p class={styles.hint}>{t('runs.showSteps')}</p>
      </Show>
    </details>
  );
}

/** `trigger` and `condition` are named for the user; any other node keeps its identifier. */
function nodeName(id: string, t: ReturnType<typeof useI18n>['t']): string {
  if (id === 'trigger') return t('runs.node.trigger');
  if (id === 'condition') return t('runs.node.condition');
  return id;
}

/** The node type a step ran, read from the copy of the workflow the run kept; undefined for the condition. */
function typeOf(run: RunDetail, nodeId: string): string | undefined {
  const { trigger, steps, condition } = run.document;
  const nodes = [trigger, ...steps, ...(condition?.then ?? []), ...(condition?.else ?? [])];
  return nodes.find((node) => node.id === nodeId)?.type;
}

function Steps(props: { run: RunDetail }) {
  const { t } = useI18n();

  return (
    <ol class={styles.steps} aria-label={t('runs.steps')}>
      <For each={props.run.steps}>
        {(step) => (
          <li class={styles.step}>
            <p>
              <strong>{nodeName(step.nodeId, t)}</strong>
              <Show when={typeOf(props.run, step.nodeId)}>{(type) => <> ({type()})</>}</Show>{' '}
              <span class={styles.status} data-status={step.status}>
                {t(`runs.status.${step.status}`)}
              </span>
            </p>
            <Show when={step.error}>{(error) => <p>{t('runs.error', { error: error() })}</p>}</Show>
            <Show when={step.outputs}>
              {(outputs) => (
                <p class={styles.hint}>
                  {Object.keys(outputs()).length > 0
                    ? t('runs.outputs', { keys: Object.keys(outputs()).join(', ') })
                    : t('runs.noOutputs')}
                </p>
              )}
            </Show>
          </li>
        )}
      </For>
    </ol>
  );
}
