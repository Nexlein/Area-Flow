// The workflow builder: blocks stacked from the trigger down, a "+" between two of them, and Save with the server's refusals shown on the blocks they concern.
// It takes the catalogue and the save as props, so it is tested without a server and the screen around it decides where they come from.
import { createSignal, For, Show } from 'solid-js';
import { isKnownCode, toRequestError, type ApiRequestError } from '../../shared/api/errors.ts';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';
import { AddSlot } from './AddSlot.tsx';
import { Block } from './Block.tsx';
import { BuilderContext, type BlockError, type BuilderContextValue } from './BuilderContext.ts';
import type { About } from './catalogue.ts';
import { ConditionBlock } from './ConditionBlock.tsx';
import { focusBlock } from './focus.ts';
import { nodesOf, setName, toDocument, type Draft, type WorkflowDocument } from './model.ts';
import { errorsByBlock, incompleteErrors, saveErrorKey } from './saveErrors.ts';
import styles from './Builder.module.css';

export type BuilderProps = {
  about: About;
  /** What the builder starts from: `emptyDraft()` for a new workflow, `fromDocument(...)` for a stored one. */
  initial: Draft;
  /** Already translated: the screen's h1. */
  title: string;
  /** Sends the workflow. It fails with the server's error (`call` of the API client), which the builder shows. */
  save: (name: string, document: WorkflowDocument) => Promise<void>;
};

export function Builder(props: BuilderProps) {
  const { t } = useI18n();
  // Read once: the draft is the builder's own from here on
  const [draft, setDraft] = createSignal(props.initial);
  const [errors, setErrors] = createSignal<ReadonlyMap<string, readonly BlockError[]>>(new Map());
  const [failure, setFailure] = createSignal<ApiRequestError>();
  const [nameMissing, setNameMissing] = createSignal(false);
  const [saved, setSaved] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [announcement, setAnnouncement] = createSignal('');

  const context: BuilderContextValue = {
    // eslint-disable-next-line solid/reactivity
    about: props.about,
    draft,
    edit: (change) => {
      setDraft(change);
      setSaved(false);
    },
    announce: setAnnouncement,
    errorsOf: (node) => errors().get(node) ?? [],
  };

  const failureText = () => {
    const code = failure()?.code ?? '';
    return t(isKnownCode(code) ? `error.${code}` : 'error.UNKNOWN');
  };

  /** Puts the keyboard on the first block that has an error, in the order they run. */
  function focusFirstError(found: ReadonlyMap<string, readonly BlockError[]>): void {
    const order = [...nodesOf(draft()).map((node) => node.id), 'condition'];
    const first = order.find((id) => found.has(id));
    if (first) focusBlock(first);
  }

  async function submit(): Promise<void> {
    setSaved(false);
    setFailure(undefined);
    setNameMissing(draft().name.trim() === '');
    const built = toDocument(draft());
    if (!built.ok) {
      const found = incompleteErrors(built.incomplete);
      setErrors(found);
      focusFirstError(found);
      return;
    }
    if (draft().name.trim() === '') return;
    setErrors(new Map());
    // The draft the document was built from: the server's places (`steps.0...`) are read against it
    const sent = draft();
    setBusy(true);
    try {
      await props.save(sent.name.trim(), built.document);
      setSaved(true);
    } catch (failed) {
      const error = toRequestError(failed);
      if (error.code === 'WORKFLOW_INVALID' && Object.keys(error.fields).length > 0) {
        const found = errorsByBlock(sent, error.fields);
        setErrors(found);
        focusFirstError(found);
      } else {
        setFailure(error);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <BuilderContext.Provider value={context}>
      <Page title={props.title}>
        {/* The live region is always in the page: one added after a change is often not announced */}
        <p class={styles.srOnly} role="status">
          {announcement()}
        </p>

        <TextField
          label={t('builder.name')}
          hint={t('builder.name.hint')}
          error={
            nameMissing() && draft().name.trim() === '' ? t('builder.name.required') : undefined
          }
          required
          maxLength={100}
          value={draft().name}
          onInput={(event) =>
            context.edit((current) => setName(current, event.currentTarget.value))
          }
        />

        <Show when={failure()}>
          <Alert tone="error" title={t('builder.error.summary')}>
            <p>{failureText()}</p>
          </Alert>
        </Show>
        <Show when={saved()}>
          <Alert tone="success">
            <p>{t('builder.saved')}</p>
          </Alert>
        </Show>
        {/* A refusal about the whole document (no step at all) belongs to no block */}
        <For each={errors().get('document') ?? []}>
          {(error) => (
            <Alert tone="error" title={t('builder.error.summary')}>
              <p>{t(saveErrorKey(error.code))}</p>
            </Alert>
          )}
        </For>

        <ol class={styles.stack} aria-label={t('builder.stack')}>
          <li class={styles.stackItem}>
            <Block id="trigger" kind="trigger" title={t('builder.trigger')} />
            <AddSlot place="steps" index={0} />
          </li>
          {/* Keyed by id, not by object: a block rebuilt on each keystroke would lose the focus */}
          <For each={draft().steps.map((node) => node.id)}>
            {(id, index) => (
              <li class={styles.stackItem}>
                <Block id={id} kind="reaction" title={t('builder.step', { n: index() + 1 })} />
                <AddSlot place="steps" index={index() + 1} />
              </li>
            )}
          </For>
          <Show when={draft().condition}>
            <li class={styles.stackItem}>
              <ConditionBlock />
            </li>
          </Show>
        </ol>

        {/* At the foot of the stack, where building ends. It moves to the title's row (Page `actions`) once the layouts are in dev */}
        <div>
          <Button variant="primary" busy={busy()} onClick={() => void submit()}>
            {t('builder.save')}
          </Button>
        </div>
      </Page>
    </BuilderContext.Provider>
  );
}
