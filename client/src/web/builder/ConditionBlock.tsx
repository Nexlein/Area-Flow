// The condition block: the value to check, how to compare it, and the two branches that follow, each its own stack of steps.
import { For, Show } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Icon } from '../../shared/ui/Icon.tsx';
import { SelectField } from '../../shared/ui/SelectField.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';
import { Toggle } from '../../shared/ui/Toggle.tsx';
import { AddSlot } from './AddSlot.tsx';
import { Block } from './Block.tsx';
import { useBuilder } from './BuilderContext.ts';
import { findNode, localized } from './catalogue.ts';
import { blockElementId, focusBlock } from './focus.ts';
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
const OPERATORS: Record<PublishedKey['type'], readonly Operator[]> = {
  string: ['equals', 'not_equals', 'contains'],
  number: ['equals', 'not_equals', 'greater_than', 'less_than'],
  boolean: ['equals', 'not_equals'],
};

export function ConditionBlock() {
  const builder = useBuilder();
  const { t, locale } = useI18n();
  const condition = () => builder.draft().condition;
  const keys = () => keysBefore(builder.draft(), builder.about, 'condition');
  const left = () =>
    keys().find(
      (key) => key.node === condition()?.left?.node && key.key === condition()?.left?.key,
    );
  const blockName = (id: string) => {
    const type = [builder.draft().trigger, ...builder.draft().steps].find((n) => n.id === id)?.type;
    const declared = type ? findNode(builder.about, type) : undefined;
    return declared ? localized(declared.label, locale()) : id;
  };
  const operators = () => OPERATORS[left()?.type ?? 'string'];
  const titleId = `${blockElementId('condition')}-title`;
  const errors = () => builder.errorsOf('condition');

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

  function remove(): void {
    builder.edit(removeCondition);
    builder.announce(t('builder.removed', { block: t('builder.condition') }));
    // The last block of the chain is where the condition was added from
    const last = builder.draft().steps.at(-1)?.id ?? 'trigger';
    focusBlock(last);
  }

  return (
    <Show when={condition()}>
      {(current) => (
        <section
          id={blockElementId('condition')}
          class={styles.block}
          aria-labelledby={titleId}
          tabIndex={-1}
        >
          <header class={styles.blockHeader}>
            <h2 id={titleId} class={styles.blockTitle}>
              {t('builder.condition')}
            </h2>
            <div class={styles.blockActions}>
              <Button variant="danger" onClick={remove}>
                <Icon name="trash" label={t('builder.condition.remove')} />
              </Button>
            </div>
          </header>

          <For each={errors()}>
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
                    block: blockName(key.node),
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

          <For each={['then', 'else'] as const}>
            {(branch) => {
              const ids = () => current()[branch].map((node) => node.id);
              const name = () => t(`builder.branch.${branch}`);
              return (
                <section class={styles.branch} aria-label={name()}>
                  <h3 class={styles.branchTitle}>{name()}</h3>
                  <AddSlot place={branch} index={0} branch={name()} />
                  <Show when={ids().length === 0}>
                    <p class={styles.empty}>{t('builder.branch.empty')}</p>
                  </Show>
                  <ol class={styles.stack}>
                    {/* Keyed by id, not by object: a block rebuilt on each keystroke would lose the focus */}
                    <For each={ids()}>
                      {(id, index) => (
                        <li class={styles.stackItem}>
                          <Block
                            id={id}
                            kind="reaction"
                            title={`${name()} · ${t('builder.step', { n: index() + 1 })}`}
                          />
                          <AddSlot place={branch} index={index() + 1} branch={name()} />
                        </li>
                      )}
                    </For>
                  </ol>
                </section>
              );
            }}
          </For>
        </section>
      )}
    </Show>
  );
}
