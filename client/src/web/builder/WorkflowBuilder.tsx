// The workflow builder: one form holding the name, the trigger, the reactions and the condition, saved as one document.
// The server's save check has the last word; its errors come back by place of the document and are shown on that node.
import { useLocation, useNavigate } from '@solidjs/router';
import { createEffect, createMemo, createSignal, onMount, Show, untrack } from 'solid-js';
import { createStore, reconcile, unwrap } from 'solid-js/store';
import { api, call } from '../../shared/api/client.ts';
import { toRequestError } from '../../shared/api/errors.ts';
import { useI18n, type Translate } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Form, type FormError } from '../../shared/ui/Form.tsx';
import { SelectField } from '../../shared/ui/SelectField.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';
import styles from './Builder.module.css';
import { ConditionSection } from './ConditionSection.tsx';
import {
  actionsOf,
  emptyDraft,
  findNode,
  fromDocument,
  keysBefore,
  setName,
  setParam,
  setTrigger,
  toDocument,
  type About,
  type Draft,
  type Workflow,
} from './model.ts';
import { NodeCard } from './NodeCard.tsx';
import { NodeList } from './NodeList.tsx';
import { failureMessage, localized, saveMessage } from './text.ts';

export interface WorkflowBuilderProps {
  about: About;
  /** The saved workflow being edited; left out for a new one. */
  saved?: { id: string; name: string; document: Workflow } | undefined;
}

/** Names the place a path of a save error is about, so the summary says where to look: "Step 2", "Condition". */
function placeOf(t: Translate, path: string): string {
  const [first, second, third] = path.split('.');
  if (first === 'trigger') return t('builder.trigger.title');
  if (first === 'steps') {
    return second === undefined
      ? t('builder.steps.title')
      : t('builder.step', { n: Number(second) + 1 });
  }
  if (first === 'condition') {
    if ((second === 'then' || second === 'else') && third !== undefined) {
      const n = Number(third) + 1;
      return second === 'then'
        ? t('builder.condition.thenStep', { n })
        : t('builder.condition.elseStep', { n });
    }
    return t('builder.condition.title');
  }
  return '';
}

export function WorkflowBuilder(props: WorkflowBuilderProps) {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const location = useLocation<{ created?: boolean } | undefined>();

  // What the last save said, by place of the document: a code, never worded here, so a language switch rewords it
  const [codes, setCodes] = createSignal<Readonly<Record<string, string>>>({});
  // The failure itself, worded when shown, so it too follows a language switch
  const [failure, setFailure] = createSignal<unknown>();
  const [saved, setSaved] = createSignal(false);
  // While the request runs, the fields take no input: an edit would be shown as saved without being it, or be lost
  const [sending, setSending] = createSignal(false);
  let fields: HTMLDivElement | undefined;
  // The attribute, not Solid's `inert={...}`: that sets a property, which jsdom ignores, so no test could see it
  createEffect(() => fields?.toggleAttribute('inert', sending()));

  // A store, not a signal: with fine-grained updates an input keeps its focus while its node changes under it
  // Read once: the builder is mounted again for another workflow, never given a new one
  const [draft, setDraft] = createStore<Draft>(
    untrack(() =>
      props.saved
        ? fromDocument(props.saved.name, props.saved.document, props.about)
        : emptyDraft(),
    ),
  );
  /** Runs a pure edit of the model and applies it; `reconcile` keeps the nodes it did not change as they were. */
  const edit = (change: (draft: Draft, about: About) => Draft, structural = false): void => {
    // A confirmation is about the document as it was saved, not as it is now
    setSaved(false);
    // The paths of the last save's errors mean something else once a node has moved, gone or come: they would land on the wrong card
    if (structural) setCodes({});
    setDraft(reconcile(change(unwrap(draft), props.about), { key: 'id' }));
  };

  const formErrors = createMemo<FormError[]>(() => {
    const list = Object.entries(codes()).map(([path, code]) => {
      const place = placeOf(t, path);
      const message = saveMessage(t, code);
      return { field: path, message: place ? t('builder.error.at', { place, message }) : message };
    });
    const other = failure();
    return other === undefined ? list : [...list, { message: failureMessage(t, other) }];
  });

  // Problems of a node itself (its type, its id): no field of its own, so its card shows them
  const nodeProblems = createMemo(() =>
    Object.fromEntries(
      Object.entries(codes())
        .filter(([path]) => /\.(type|id)$/.test(path))
        .map(([path, code]) => [path, saveMessage(t, code)]),
    ),
  );

  async function save(): Promise<void> {
    setSaved(false);
    setFailure(undefined);
    // What needs no server: a workflow without a name or a trigger cannot be sent at all
    const local: Record<string, string> = {};
    if (draft.name.trim() === '') local['name'] = 'name_required';
    // An emptied number: the field holds no number, and the save would only say the kinds differ
    const { condition } = draft;
    const left =
      condition &&
      keysBefore(unwrap(draft), props.about, 'condition').find(
        (key) => key.node === condition.left.node && key.key === condition.left.key,
      );
    if (condition?.right === '' && left?.type === 'number')
      local['condition.right'] = 'right_required';
    const document = toDocument(unwrap(draft));
    if (!document) local['trigger.type'] = 'trigger_required';
    if (!document || Object.keys(local).length > 0) {
      setCodes(local);
      return;
    }
    setCodes({});

    const body = { name: draft.name.trim(), document };
    // Enter in a field submits too, and `inert` takes its focus away: it is given back once the answer is there
    const focused = globalThis.document.activeElement;
    setSending(true);
    try {
      if (props.saved) {
        await call(api.PUT('/workflows/{id}', { params: { path: { id: props.saved.id } }, body }));
        setSaved(true);
      } else {
        const created = await call(api.POST('/workflows', { body }));
        // The screen is mounted again for the saved workflow: it says so there
        navigate(`/workflows/${created.id}`, { replace: true, state: { created: true } });
      }
    } catch (error) {
      const refused = toRequestError(error);
      // The save check names every faulty place: show each on its node. Anything else is worded as on every screen
      if (refused.code === 'WORKFLOW_INVALID') setCodes({ ...refused.fields });
      else setFailure(refused);
    } finally {
      setSending(false);
      if (focused instanceof HTMLElement && fields?.contains(focused)) focused.focus();
    }
  }

  const trigger = () => draft.trigger;
  // Just created: the screen was mounted again for the saved workflow, and the confirmation comes once its region exists
  onMount(() => {
    if (location.state?.created) setSaved(true);
  });

  return (
    <Form onSubmit={save} errors={formErrors()}>
      {/* Always mounted, so a screen reader announces what appears in it */}
      <div role="status">
        <Show when={saved()}>
          <Alert tone="success">{t('builder.saved')}</Alert>
        </Show>
      </div>

      <div ref={fields} class={styles.fields}>
        <TextField
          name="name"
          label={t('builder.name')}
          hint={t('builder.nameHint')}
          required
          maxLength={100}
          value={draft.name}
          onInput={(event) => {
            const name = event.currentTarget.value;
            edit((current) => setName(current, name));
          }}
        />

        <section class={styles.section} aria-labelledby="builder-trigger">
          <h2 id="builder-trigger" class={styles.sectionTitle}>
            {t('builder.trigger.title')}
          </h2>
          <Show
            when={actionsOf(props.about).length > 0}
            fallback={<p class={styles.empty}>{t('builder.trigger.none')}</p>}
          >
            <SelectField
              name="trigger.type"
              label={t('builder.trigger.label')}
              required
              options={[
                ...(trigger() ? [] : [{ value: '', label: t('builder.trigger.choose') }]),
                ...actionsOf(props.about).map(({ service, node }) => ({
                  value: node.id,
                  label: `${service.name}: ${localized(node.label, locale())}`,
                })),
              ]}
              value={trigger()?.type ?? ''}
              onChange={(event) => {
                const typeId = event.currentTarget.value;
                edit((current, about) => setTrigger(current, about, typeId), true);
              }}
            />
          </Show>
          <Show when={trigger()}>
            {(node) => (
              <NodeCard
                title={t('builder.trigger.title')}
                node={node()}
                entry={findNode(props.about, node().type)}
                path="trigger"
                // The trigger runs first and takes fixed values only
                keys={[]}
                onParam={(name, value) =>
                  edit((current) => setParam(current, { list: 'trigger' }, name, value))
                }
              />
            )}
          </Show>
        </section>

        <section class={styles.section} aria-labelledby="builder-steps">
          <h2 id="builder-steps" class={styles.sectionTitle}>
            {t('builder.steps.title')}
          </h2>
          <Show when={trigger()} fallback={<p class={styles.empty}>{t('builder.steps.need')}</p>}>
            <NodeList
              list="steps"
              draft={draft}
              about={props.about}
              edit={edit}
              problems={nodeProblems()}
              addName="steps"
              empty="builder.steps.empty"
              titleOf={(n) => t('builder.step', { n })}
              listName={t('builder.steps.title')}
            />
          </Show>
        </section>

        <ConditionSection draft={draft} about={props.about} edit={edit} problems={nodeProblems()} />
      </div>

      <Button type="submit" variant="primary">
        {t('builder.save')}
      </Button>
    </Form>
  );
}
