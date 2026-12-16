// Holds the workflow being built for both pages of the builder, so a block's page and the stack share one draft, and saves it.
// It takes the catalogue and the save as props, so it is tested without a server and the screen around it decides where they come from.
import { createSignal, type ParentProps } from 'solid-js';
import { isKnownCode, toRequestError, type ApiRequestError } from '../../shared/api/errors.ts';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { BuilderContext, type BlockError, type BuilderContextValue } from './BuilderContext.ts';
import type { About } from './catalogue.ts';
import { focusBlock } from './focus.ts';
import { nodesOf, toDocument, type Draft, type WorkflowDocument } from './model.ts';
import { errorsByBlock, incompleteErrors } from './saveErrors.ts';
import styles from './Builder.module.css';

export type BuilderProviderProps = ParentProps<{
  about: About;
  /** What the builder starts from: `emptyDraft()` for a new workflow, `fromDocument(...)` for a stored one. */
  initial: Draft;
  /** Where the stack page is (`/workflows/new`): a block's page is one segment below it. */
  basePath: string;
  /** True when the draft is a stored workflow opened again. */
  editing?: boolean;
  /** Sends the workflow. It fails with the server's error (`call` of the API client), which the builder shows. */
  save: (name: string, document: WorkflowDocument) => Promise<void>;
}>;

export function BuilderProvider(props: BuilderProviderProps) {
  const { t } = useI18n();
  // Read once: the draft is the builder's own from here on
  const [draft, setDraft] = createSignal(props.initial);
  const [errors, setErrors] = createSignal<ReadonlyMap<string, readonly BlockError[]>>(new Map());
  const [failure, setFailure] = createSignal<ApiRequestError>();
  const [nameMissing, setNameMissing] = createSignal(false);
  const [saved, setSaved] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [announcement, setAnnouncement] = createSignal('');

  // The base without its closing slash, so `/` and `/workflows/new` both give `${root}/${id}`
  // eslint-disable-next-line solid/reactivity
  const root = props.basePath.replace(/\/$/, '');

  const failureText = () => {
    const current = failure();
    if (!current) return undefined;
    return t(isKnownCode(current.code) ? `error.${current.code}` : 'error.UNKNOWN');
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

  const context: BuilderContextValue = {
    // eslint-disable-next-line solid/reactivity
    about: props.about,
    // eslint-disable-next-line solid/reactivity
    editing: props.editing ?? false,
    draft,
    edit: (change) => {
      setDraft(change);
      setSaved(false);
    },
    announce: setAnnouncement,
    errorsOf: (node) => errors().get(node) ?? [],
    stackPath: root === '' ? '/' : root,
    blockPath: (id) => `${root}/${id}`,
    form: { nameMissing, saved, busy, failureText, submit },
  };

  return (
    <BuilderContext.Provider value={context}>
      {/* The live region is always in the page: one added after a change is often not announced. It sits above the pages, so it outlives a move between them */}
      <p class={styles.srOnly} role="status">
        {announcement()}
      </p>
      {props.children}
    </BuilderContext.Provider>
  );
}
