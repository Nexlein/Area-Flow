// The workflow on one page: its name, the blocks stacked from the trigger down as cards, a "+" between two of them, and Save with the server's refusals shown on the cards they concern.
import { A } from '@solidjs/router';
import { For, Show } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';
import { AddSlot } from './AddSlot.tsx';
import { BlockCard } from './BlockCard.tsx';
import { useBuilder } from './BuilderContext.ts';
import { ConditionCard } from './ConditionCard.tsx';
import { setName } from './model.ts';
import { saveErrorKey } from './saveErrors.ts';
import styles from './Builder.module.css';

export function StackPage() {
  const builder = useBuilder();
  const { t } = useI18n();
  const { form } = builder;

  return (
    <Page title={t(builder.editing ? 'builder.title.edit' : 'builder.title.new')}>
      <TextField
        label={t('builder.name')}
        hint={t('builder.name.hint')}
        error={
          form.nameMissing() && builder.draft().name.trim() === ''
            ? t('builder.name.required')
            : undefined
        }
        required
        maxLength={100}
        value={builder.draft().name}
        onInput={(event) => builder.edit((current) => setName(current, event.currentTarget.value))}
      />

      <Show when={form.failureText()}>
        {(text) => (
          <Alert tone="error" title={t('builder.error.summary')}>
            <p>{text()}</p>
          </Alert>
        )}
      </Show>
      <Show when={form.saved()}>
        <Alert tone="success">
          <p>{t('builder.saved')}</p>
          {/* A new workflow is created disabled: without this step it never runs */}
          <p>
            <A href="/workflows">{t('builder.saved.next')}</A>
          </p>
        </Alert>
      </Show>
      {/* A refusal about the whole document (no step at all) belongs to no block */}
      <For each={builder.errorsOf('document')}>
        {(error) => (
          <Alert tone="error" title={t('builder.error.summary')}>
            <p>{t(saveErrorKey(error.code))}</p>
          </Alert>
        )}
      </For>

      <ol class={styles.stack} aria-label={t('builder.stack')}>
        <li class={styles.stackItem}>
          <BlockCard id="trigger" />
          <AddSlot place="steps" index={0} />
        </li>
        {/* Keyed by id, not by object: a card rebuilt on each change would lose the focus */}
        <For each={builder.draft().steps.map((node) => node.id)}>
          {(id, index) => (
            <li class={styles.stackItem}>
              <BlockCard id={id} />
              <AddSlot place="steps" index={index() + 1} />
            </li>
          )}
        </For>
        <Show when={builder.draft().condition}>
          <li class={styles.stackItem}>
            <ConditionCard />
          </li>
        </Show>
      </ol>

      {/* At the foot of the stack, where building ends. It moves to the title's row (Page `actions`) in a later change */}
      <div>
        <Button variant="primary" busy={form.busy()} onClick={() => void form.submit()}>
          {t('builder.save')}
        </Button>
      </div>
    </Page>
  );
}
