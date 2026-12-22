// The logged-in home: the user's workflows as cards showing the Services each links and what it does, with its on/off switch.
// The one place a workflow is turned on or off; a server refusal to turn one on is shown on its card, each faulty place named.
import { A, useLocation, useNavigate } from '@solidjs/router';
import { createSignal, For, Show, untrack } from 'solid-js';
import { api, call } from '../../shared/api/client.ts';
import { toRequestError } from '../../shared/api/errors.ts';
import { Resource } from '../../shared/api/Resource.tsx';
import { Alert } from '../../shared/design/Alert.tsx';
import { buttonClass } from '../../shared/design/Button.tsx';
import { Surface } from '../../shared/design/Surface.tsx';
import { Switch } from '../../shared/design/Switch.tsx';
import { useI18n, type MessageKey } from '../../shared/i18n/i18n.tsx';
import { findNode, localized, type About } from '../builder/catalogue.ts';
import { AppFrame } from './app/AppFrame.tsx';
import { ServiceChain, type ChainService } from './ServiceChain.tsx';
import { WorkflowDetail } from './WorkflowDetail.tsx';
import { BUILDER_PATH } from './workflowPaths.ts';
import styles from './Workflows.module.css';
import { reactionServices, serviceFor, type WorkflowSummary } from './workflowServices.ts';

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
  /** Any other failure: nothing changed on the server. */
  | { failed: true };

export function Workflows() {
  const { t } = useI18n();
  const detail = useDetail();

  return (
    <AppFrame
      title={t('workflows.title')}
      lead={t('workflows.intro')}
      action={
        <A href={BUILDER_PATH} class={buttonClass('primary')}>
          {t('workflows.new')}
        </A>
      }
    >
      <Resource load={load}>
        {({ workflows, about }) => (
          <Show when={workflows.length > 0} fallback={<Empty />}>
            <ul class={styles.grid}>
              <For each={workflows}>
                {(workflow) => (
                  <li>
                    <WorkflowCard workflow={workflow} about={about} detail={detail} />
                  </li>
                )}
              </For>
            </ul>
          </Show>
        )}
      </Resource>
    </AppFrame>
  );
}

/**
 * The list, and the catalogue that names its Services and nodes. Only the list must load: without the catalogue, a
 * card still shows each Service by its id's letter and leaves out the sentence of what it does.
 */
async function load(): Promise<{ workflows: WorkflowSummary[]; about: About | null }> {
  const [workflows, about] = await Promise.all([
    call(api.GET('/workflows')),
    api.GET('/about.json').then(
      ({ data }) => data ?? null,
      () => null,
    ),
  ]);
  return { workflows, about };
}

/** A new account's first sight: two Services joined, what a workflow is, and "New workflow" just above. */
function Empty() {
  const { t } = useI18n();
  return (
    <Surface as="section" class={styles.empty} aria-labelledby="workflows-empty">
      <ServiceChain
        services={[
          { id: 'github', name: 'GitHub' },
          { id: 'discord', name: 'Discord' },
        ]}
        size="large"
        on="paper"
      />
      <h2 id="workflows-empty" class={styles.emptyTitle}>
        {t('workflows.empty')}
      </h2>
      <p class={styles.emptyLead}>{t('workflows.emptyLead')}</p>
    </Surface>
  );
}

/** The most balls a card draws, the "+N" ball included: what fits beside the switch on the narrowest card. */
const MAX_BALLS = 3;

/**
 * The trigger's Service, then each REAction Service once, in run order: GitHub → GitHub still reads as "GitHub does
 * something on GitHub". Past MAX_BALLS, the last ball counts the Services left out.
 */
function chainOf(
  about: About | null,
  workflow: WorkflowSummary,
): { services: ChainService[]; more: number } {
  const all = [serviceFor(about, workflow.trigger), ...reactionServices(about, workflow)];
  if (all.length <= MAX_BALLS) return { services: all, more: 0 };
  return { services: all.slice(0, MAX_BALLS - 1), more: all.length - (MAX_BALLS - 1) };
}

/**
 * The details shown over the list, kept in the browser history entry rather than the address: opening them adds an
 * entry, so Back closes them; the address stays /workflows.
 */
type DetailState = { detail?: string } | null;

function useDetail() {
  const location = useLocation<DetailState>();
  const navigate = useNavigate();
  return {
    shown: () => location.state?.detail,
    open: (id: string) => navigate(location.pathname, { state: { detail: id } }),
    // The entry the details added; Back does the same
    close: () => navigate(-1),
  };
}

function WorkflowCard(props: {
  workflow: WorkflowSummary;
  about: About | null;
  detail: ReturnType<typeof useDetail>;
}) {
  const { t, locale } = useI18n();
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
          : { failed: true },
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

  // "New issue → Send a message and 2 more", in the reader's language; none without the catalogue.
  // Only the first REAction is named, so a long workflow keeps a one-line card: the builder shows them all.
  const does = () => {
    const about = props.about;
    if (!about) return null;
    const label = (type: string) => {
      const node = findNode(about, type);
      return node ? localized(node.label, locale()) : null;
    };
    const trigger = label(props.workflow.trigger);
    const [first, ...rest] = props.workflow.reactions;
    const reaction = first === undefined ? null : label(first);
    if (!trigger || !reaction) return null;
    const more =
      rest.length === 0
        ? ''
        : rest.length === 1
          ? t('workflows.more.one')
          : t('workflows.more.other', { count: rest.length });
    return { trigger, reaction: reaction + more };
  };

  const chain = () => chainOf(props.about, props.workflow);

  return (
    <>
      {/* Named by the workflow's name, not by its heading: the heading holds the button, named "Details of …" */}
      <article
        class={styles.card}
        aria-label={props.workflow.name}
        data-on={enabled() ? '' : undefined}
      >
        <div class={styles.top}>
          <ServiceChain services={chain().services} more={chain().more} size="small" on="paper" />
          {/* Above the card's link, so it stays a control of its own; the name is the title below */}
          <span class={styles.state}>
            {/* The switch already says on or off to a screen reader: the word is for the eye */}
            <span aria-hidden="true">{enabled() ? t('workflows.on') : t('workflows.off')}</span>
            <Switch
              label={props.workflow.name}
              hideLabel
              checked={enabled()}
              disabled={busy()}
              onChange={(requested) => void change(requested)}
            />
          </span>
        </div>
        <h2 class={styles.name}>
          {/* The card's one button: it opens the details, and its hit area is stretched over the whole card (CSS) */}
          <button
            type="button"
            class={styles.open}
            aria-label={t('workflows.details', { name: props.workflow.name })}
            aria-haspopup="dialog"
            onClick={() => props.detail.open(props.workflow.id)}
          >
            {props.workflow.name}
          </button>
        </h2>
        <Show when={does()}>
          {(text) => (
            <p class={styles.does}>
              {text().trigger}
              <span aria-hidden="true"> → </span>
              <span class="visually-hidden">{t('workflows.then')}</span>
              {text().reaction}
            </p>
          )}
        </Show>
        <Show when={refusal()}>
          {(places) => (
            <Alert>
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
          <Alert>
            <p>{t('workflows.failed', { name: props.workflow.name })}</p>
          </Alert>
        </Show>
      </article>
      {/* Beside the card, not in it: hovering the open details does not lift the card behind */}
      <WorkflowDetail
        open={props.detail.shown() === props.workflow.id}
        onClose={() => props.detail.close()}
        workflow={props.workflow}
        about={props.about}
        enabled={enabled()}
      />
    </>
  );
}
