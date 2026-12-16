// The user's workflows, each with an on/off switch and a link to its runs: the one place a workflow is turned on or off.
// A server refusal to turn one on (it no longer matches the Services) is shown with each faulty place named.
import { A } from '@solidjs/router';
import { createSignal, For, Show, untrack } from 'solid-js';
import { api, call } from '../../shared/api/client.ts';
import { toRequestError } from '../../shared/api/errors.ts';
import { Resource } from '../../shared/api/Resource.tsx';
import type { paths } from '../../shared/api/schema.d.ts';
import { useI18n, type MessageKey } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { ListLayout } from '../layout/ListLayout.tsx';
import { BUILDER_PATH, editPath } from './WorkflowBuilder.tsx';
import { Toggle } from '../../shared/ui/Toggle.tsx';
import styles from './WorkflowList.module.css';

type WorkflowSummary =
  paths['/workflows']['get']['responses'][200]['content']['application/json'][number];

/** The codes the server's save check gives, which the dictionaries have a sentence for. */
const PROBLEM_CODES = [
  'unknown_node_type',
  'wrong_node_kind',
  'param_required',
  'unknown_param',
  'invalid_param_type',
  'invalid_choice',
  'invalid_text',
  'key_path_unclosed',
  'key_path_malformed',
  'key_path_in_trigger',
  'key_type_mismatch',
  'unknown_node',
  'node_not_earlier',
  'unknown_key',
  'invalid_node_id',
  'duplicate_node_id',
  'operator_not_for_type',
  'right_type_mismatch',
  'no_reaction',
  'empty_condition',
] as const;
type ProblemCode = (typeof PROBLEM_CODES)[number];

const isProblemCode = (code: string): code is ProblemCode =>
  (PROBLEM_CODES as readonly string[]).includes(code);

type Outcome =
  /** The server refused to turn it on: place to code, for each faulty place. */
  | { refused: [place: string, code: string][] }
  /** Any other failure: the error code, worded by the shared texts. */
  | { failed: string };

export function WorkflowList() {
  const { t } = useI18n();

  return (
    <ListLayout
      title={t('workflows.title')}
      action={<A href={BUILDER_PATH}>{t('workflows.new')}</A>}
    >
      <p>{t('workflows.intro')}</p>
      <Resource load={() => call(api.GET('/workflows'))}>
        {(workflows) => (
          <Show when={workflows.length > 0} fallback={<p>{t('workflows.empty')}</p>}>
            <ul class={styles.list}>
              <For each={workflows}>
                {(workflow) => (
                  <li class={styles.row}>
                    <WorkflowRow workflow={workflow} />
                  </li>
                )}
              </For>
            </ul>
          </Show>
        )}
      </Resource>
    </ListLayout>
  );
}

function WorkflowRow(props: { workflow: WorkflowSummary }) {
  const { t } = useI18n();
  // The switch shows what the server last confirmed, never what was only asked for
  const [enabled, setEnabled] = createSignal(untrack(() => props.workflow.enabled));
  const [busy, setBusy] = createSignal(false);
  const [outcome, setOutcome] = createSignal<Outcome | null>(null);

  const change = async (requested: boolean): Promise<void> => {
    setBusy(true);
    setOutcome(null);
    const params = { params: { path: { id: props.workflow.id } } };
    try {
      const saved = await call(
        requested
          ? api.POST('/workflows/{id}/enable', params)
          : api.POST('/workflows/{id}/disable', params),
      );
      setEnabled(saved.enabled);
    } catch (failure) {
      const error = toRequestError(failure);
      setOutcome(
        error.code === 'WORKFLOW_INVALID'
          ? { refused: Object.entries(error.fields) }
          : { failed: error.code },
      );
    } finally {
      setBusy(false);
    }
  };

  const refusal = () => {
    const current = outcome();
    return current && 'refused' in current ? current.refused : null;
  };
  const failed = () => {
    const current = outcome();
    return current !== null && 'failed' in current;
  };

  const problemText = (code: string): string =>
    t(
      isProblemCode(code)
        ? (`workflows.problem.${code}` satisfies MessageKey)
        : 'workflows.problem.other',
    );

  return (
    <>
      <Toggle
        label={props.workflow.name}
        checked={enabled()}
        disabled={busy()}
        onChange={(requested) => void change(requested)}
      />
      {/* Short on screen, where the name is just beside; a screen reader still hears which workflow */}
      <A
        href={editPath(props.workflow.id)}
        aria-label={t('workflows.edit', { name: props.workflow.name })}
      >
        {t('workflows.edit.short')}
      </A>
      <A
        href={`/workflows/${props.workflow.id}/runs`}
        aria-label={t('workflows.runs', { name: props.workflow.name })}
      >
        {t('workflows.runs.short')}
      </A>
      <Show when={refusal()}>
        {(places) => (
          <Alert tone="error">
            <p>{t('workflows.refused', { name: props.workflow.name })}</p>
            <ul>
              <For each={places()}>
                {([place, code]) => (
                  <li>{t('workflows.refusedPlace', { place, problem: problemText(code) })}</li>
                )}
              </For>
            </ul>
          </Alert>
        )}
      </Show>
      <Show when={failed()}>
        <Alert tone="error">
          <p>{t('workflows.failed', { name: props.workflow.name })}</p>
        </Alert>
      </Show>
    </>
  );
}
