// The page of the condition, opened from its card: the value to check, how to compare it and what to compare it with.
import { A } from '@solidjs/router';
import { For, Show } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Icon } from '../../shared/ui/Icon.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { SelectField } from '../../shared/ui/SelectField.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';
import { Toggle } from '../../shared/ui/Toggle.tsx';
import { actionLabel } from './blockInfo.ts';
import { useBuilder } from './BuilderContext.ts';
import { localized } from './catalogue.ts';
import {
  keysBefore,
  removeCondition,
  setCondition,
  type Operator,
  type PublishedKey,
} from './model.ts';
import { NumberField } from './NumberField.tsx';
import { saveErrorKey } from './saveErrors.ts';
import styles from './Builder.module.css';

/** What each kind of value can be compared with (workflow-model.md, "Condition types"): text is not ordered, yes/no is not a size. */
export const OPERATORS: Record<PublishedKey['type'], readonly Operator[]> = {
  string: ['equals', 'not_equals', 'contains'],
  number: ['equals', 'not_equals', 'greater_than', 'less_than'],
  boolean: ['equals', 'not_equals'],
};

export function ConditionPage() {
  const builder = useBuilder();
  const { t, locale } = useI18n();
  const condition = () => builder.draft().condition;
  const keys = () => keysBefore(builder.draft(), builder.about, 'condition');
  const left = () =>
    keys().find(
      (key) => key.node === condition()?.left?.node && key.key === condition()?.left?.key,
    );
  const operators = () => OPERATORS[left()?.type ?? 'string'];

  function pick(value: string): void {
    const key = keys().find((candidate) => `${candidate.node}.${candidate.key}` === value);
    if (!key) return;
    builder.edit((draft) =>
      setCondition(draft, {
        left: { node: key.node, key: key.key },
        // What was compared with belongs to the old kind of value: start again from the safe choice
        operator: 'equals',
        right: key.type === 'boolean' ? false : '',
      }),
    );
  }

  return (
    <Show when={condition()}>
      {(current) => (
        <Page title={t('builder.condition')} width="narrow">
          <p>
            <A href={builder.stackPath}>{t('builder.back')}</A>
          </p>

          <For each={builder.errorsOf('condition')}>
            {(error) => (
              <Alert tone="error">
                <p>{t(saveErrorKey(error.code))}</p>
              </Alert>
            )}
          </For>

          <div class={styles.blockBody}>
            <SelectField
              label={t('builder.condition.left')}
              options={[
                { value: '', label: t('builder.pick.placeholder') },
                ...keys().map((key) => ({
                  value: `${key.node}.${key.key}`,
                  label: t('builder.insert.option', {
                    block: actionLabel(builder.draft(), builder.about, key.node, locale()),
                    key: localized(key.label, locale()),
                  }),
                })),
              ]}
              value={current().left ? `${current().left?.node}.${current().left?.key}` : ''}
              onChange={(event) => pick(event.currentTarget.value)}
            />
            <Show when={left()}>
              {(key) => (
                <>
                  <SelectField
                    label={t('builder.condition.operator')}
                    options={operators().map((operator) => ({
                      value: operator,
                      label: t(`builder.operator.${operator}`),
                    }))}
                    value={current().operator}
                    onChange={(event) => {
                      const operator = operators().find((o) => o === event.currentTarget.value);
                      if (operator) builder.edit((draft) => setCondition(draft, { operator }));
                    }}
                  />
                  <Show when={key().type === 'string'}>
                    <TextField
                      label={t('builder.condition.right')}
                      value={String(current().right)}
                      onInput={(event) =>
                        builder.edit((draft) =>
                          setCondition(draft, { right: event.currentTarget.value }),
                        )
                      }
                    />
                  </Show>
                  <Show when={key().type === 'number'}>
                    <NumberField
                      label={t('builder.condition.right')}
                      value={current().right}
                      onValue={(right) => builder.edit((draft) => setCondition(draft, { right }))}
                    />
                  </Show>
                  <Show when={key().type === 'boolean'}>
                    <Toggle
                      label={t('builder.condition.right')}
                      checked={current().right === true}
                      onChange={(right) => builder.edit((draft) => setCondition(draft, { right }))}
                    />
                  </Show>
                </>
              )}
            </Show>
          </div>

          <div class={styles.blockActions}>
            <Button
              variant="danger"
              onClick={() => {
                // The page then finds its condition gone and returns to the stack
                builder.edit(removeCondition);
                builder.announce(t('builder.removed', { block: t('builder.condition') }));
              }}
            >
              <Icon name="trash" label={t('builder.condition.remove')} />
            </Button>
          </div>
        </Page>
      )}
    </Show>
  );
}
