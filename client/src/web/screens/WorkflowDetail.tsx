// The details of one workflow, over the list: its Services, whether it is on, the way to edit it, and the history of its runs.
// The space beside the history is kept for a preview of the builder, drawn once the builder is rebuilt.
import { A } from '@solidjs/router';
import { createSignal, createUniqueId, For, Show, untrack } from 'solid-js';
import { api, call } from '../../shared/api/client.ts';
import { Resource } from '../../shared/api/Resource.tsx';
import type { paths } from '../../shared/api/schema.d.ts';
import { Alert } from '../../shared/design/Alert.tsx';
import { Button, buttonClass } from '../../shared/design/Button.tsx';
import { Dialog } from '../../shared/design/Dialog.tsx';
import { useI18n, type MessageKey } from '../../shared/i18n/i18n.tsx';
import type { About } from '../builder/catalogue.ts';
import { ServiceLogo } from './ServiceLogo.tsx';
import styles from './WorkflowDetail.module.css';
import { editPath } from './workflowPaths.ts';
import { servicesUsed, type WorkflowSummary } from './workflowServices.ts';

type RunPage =
  paths['/workflows/{id}/runs']['get']['responses'][200]['content']['application/json'];
type Run = RunPage['runs'][number];

export type WorkflowDetailProps = {
  open: boolean;
  onClose: () => void;
  workflow: WorkflowSummary;
  about: About | null;
  /** As its card's switch last saw it. */
  enabled: boolean;
};

export function WorkflowDetail(props: WorkflowDetailProps) {
  const { t, locale } = useI18n();
  const titleId = createUniqueId();
  const servicesId = createUniqueId();

  const created = () =>
    new Intl.DateTimeFormat(locale(), { dateStyle: 'long' }).format(
      new Date(props.workflow.createdAt),
    );

  return (
    <Dialog open={props.open} onClose={() => props.onClose()} labelledBy={titleId}>
      {/* Drawn, and its runs loaded, only while open: closed details cost nothing */}
      <Show when={props.open}>
        <div class={styles.layout}>
          <header class={styles.head}>
            <div class={styles.titles}>
              <h2 id={titleId} class={styles.title}>
                {props.workflow.name}
              </h2>
              <p class={styles.created}>
                <time datetime={props.workflow.createdAt}>
                  {t('workflows.detail.created', { date: created() })}
                </time>
              </p>
            </div>
            <div class={styles.meta}>
              <div class={styles.used}>
                <span id={servicesId}>{t('workflows.detail.services')}</span>
                {/* The logos are the only thing naming each Service here, so each is read as its name */}
                <ul class={styles.logos} aria-labelledby={servicesId}>
                  <For each={servicesUsed(props.about, props.workflow)}>
                    {(service) => (
                      <li>
                        <ServiceLogo service={service} size="small" named />
                      </li>
                    )}
                  </For>
                </ul>
              </div>
              <span class={styles.status} data-on={props.enabled ? '' : undefined}>
                {props.enabled ? t('workflows.on') : t('workflows.off')}
              </span>
              <A href={editPath(props.workflow.id)} class={buttonClass('primary')}>
                {t('workflows.detail.edit')}
              </A>
              <Button variant="secondary" onClick={() => props.onClose()}>
                {t('workflows.detail.close')}
              </Button>
            </div>
          </header>
          <div class={styles.body}>
            {/* Kept for the builder's preview of this workflow */}
            <div class={styles.preview} aria-hidden="true" />
            <section class={styles.history} aria-labelledby={`${titleId}-history`}>
              <h3 id={`${titleId}-history`} class={styles.historyTitle}>
                {t('workflows.detail.history')}
              </h3>
              <p class={styles.historyLead}>{t('workflows.detail.historyLead')}</p>
              <Resource
                load={() =>
                  call(
                    api.GET('/workflows/{id}/runs', {
                      params: { path: { id: props.workflow.id } },
                    }),
                  )
                }
              >
                {(page) => <History first={page} workflow={props.workflow} />}
              </Resource>
            </section>
          </div>
        </div>
      </Show>
    </Dialog>
  );
}

/** The runs, newest first, then the workflow's creation; older pages on demand. */
function History(props: { first: RunPage; workflow: WorkflowSummary }) {
  const { t } = useI18n();
  // The first page seeds the list once; later pages are added to it here
  const [runs, setRuns] = createSignal<Run[]>(untrack(() => props.first.runs));
  const [next, setNext] = createSignal(untrack(() => props.first.next));
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(false);

  const older = async (): Promise<void> => {
    const before = next();
    if (before === null) return;
    setLoading(true);
    setFailed(false);
    try {
      const page = await call(
        api.GET('/workflows/{id}/runs', {
          params: { path: { id: props.workflow.id }, query: { before } },
        }),
      );
      setRuns((shown) => [...shown, ...page.runs]);
      setNext(page.next);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Show when={runs().length === 0}>
        <p class={styles.none}>{t('runs.empty')}</p>
      </Show>
      <ol class={styles.timeline}>
        <For each={runs()}>
          {(run) => (
            <Event
              status={run.status}
              title={t(`runs.status.${run.status}` satisfies MessageKey)}
              text={
                run.failure ? t(`runs.failure.${run.failure.code}` satisfies MessageKey) : undefined
              }
              at={run.startedAt}
            />
          )}
        </For>
        {/* Only once every run is shown, so it is the real start of the history */}
        <Show when={next() === null}>
          <Event
            status="created"
            title={t('workflows.detail.createdEvent')}
            at={props.workflow.createdAt}
          />
        </Show>
      </ol>
      <Show when={failed()}>
        <Alert>
          <p>{t('workflows.detail.olderFailed')}</p>
        </Alert>
      </Show>
      <Show when={next() !== null}>
        <Button variant="secondary" disabled={loading()} onClick={() => void older()}>
          {t('runs.more')}
        </Button>
      </Show>
    </>
  );
}

/** One line of the history: a dot in its colour, what happened, and how long ago, the exact time on hover. */
function Event(props: {
  status: Run['status'] | 'created';
  title: string;
  text?: string;
  at: string;
}) {
  const { locale } = useI18n();
  const exact = () =>
    new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(props.at),
    );

  return (
    <li class={styles.event} data-status={props.status}>
      {/* The colour repeats the title, which says it in words */}
      <span class={styles.dot} aria-hidden="true" />
      <div class={styles.eventText}>
        <p class={styles.eventTitle}>{props.title}</p>
        <Show when={props.text}>
          <p class={styles.eventDetail}>{props.text}</p>
        </Show>
      </div>
      <time class={styles.ago} datetime={props.at} title={exact()}>
        {ago(props.at, locale())}
      </time>
    </li>
  );
}

const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** "4 minutes ago", "yesterday", "il y a 8 jours": the largest unit that fits, in the reader's language. */
export function ago(at: string, locale: string, now = Date.now()): string {
  const seconds = Math.round((Date.parse(at) - now) / 1000);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  }
  return format.format(0, 'second'); // "now", "maintenant"
}
