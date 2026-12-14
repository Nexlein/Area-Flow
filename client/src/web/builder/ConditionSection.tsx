// The condition of the workflow: what it compares, and the two lists of reactions it chooses between.
import { createUniqueId, Show } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { SelectField } from '../../shared/ui/SelectField.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';
import styles from './Builder.module.css';
import {
  addCondition,
  keysBefore,
  operatorsFor,
  removeCondition,
  setCondition,
  type About,
  type Draft,
  type Value,
} from './model.ts';
import { createNumberText, keyOptions } from './ParamEditor.tsx';
import { NodeList } from './NodeList.tsx';

export interface ConditionSectionProps {
  draft: Draft;
  about: About;
  edit: (change: (draft: Draft, about: About) => Draft, structural?: boolean) => void;
  problems: Readonly<Record<string, string>>;
}

/** The value a condition compares a number with. Emptied, it holds the empty text, which the save refuses: never the old number. */
function NumberRight(props: { value: Value; onChange: (value: Value) => void }) {
  const { t } = useI18n();
  const [text, onInput] = createNumberText(
    () => props.value,
    (number) => props.onChange(number ?? ''),
  );
  return (
    <TextField
      name="condition.right"
      label={t('builder.condition.right')}
      type="number"
      value={text()}
      onInput={(event) => onInput(event.currentTarget)}
    />
  );
}

export function ConditionSection(props: ConditionSectionProps) {
  const { t, locale } = useI18n();
  const titleId = createUniqueId();
  let section: HTMLElement | undefined;
  // Every value a node publishes before the condition: what it can compare
  const keys = () => keysBefore(props.draft, props.about, 'condition');
  const leftValue = (condition: { left: { node: string; key: string } }) =>
    `${condition.left.node}.${condition.left.key}`;

  return (
    <section class={styles.section} aria-labelledby={titleId} ref={section}>
      <h2 id={titleId} class={styles.sectionTitle}>
        {t('builder.condition.title')}
      </h2>

      <Show
        when={props.draft.condition}
        fallback={
          <>
            <p class={styles.description}>{t('builder.condition.intro')}</p>
            <Show when={keys().length === 0}>
              <p class={styles.empty}>{t('builder.condition.need')}</p>
            </Show>
            <div>
              <Button
                variant="secondary"
                aria-disabled={keys().length === 0 ? true : undefined}
                onClick={() => {
                  if (keys().length > 0) props.edit(addCondition, true);
                }}
              >
                {t('builder.condition.add')}
              </Button>
            </div>
          </>
        }
      >
        {(condition) => {
          const left = () =>
            keys().find((key) => `${key.node}.${key.key}` === leftValue(condition()));
          // A key that is gone (its node was removed) stays listed, so the select does not silently show another one
          const leftOptions = () => [
            ...(left() ? [] : [{ value: leftValue(condition()), label: leftValue(condition()) }]),
            ...keyOptions(keys(), t, locale),
          ];
          const type = () => left()?.type ?? 'string';
          const setRight = (value: Value) =>
            props.edit((draft, about) => setCondition(draft, about, { right: value }));

          return (
            <>
              <SelectField
                name="condition.left"
                label={t('builder.condition.left')}
                options={leftOptions()}
                value={leftValue(condition())}
                onChange={(event) => {
                  const [node = '', key = ''] = event.currentTarget.value.split('.');
                  props.edit((draft, about) => setCondition(draft, about, { left: { node, key } }));
                }}
              />
              <SelectField
                name="condition.operator"
                label={t('builder.condition.operator')}
                options={operatorsFor(type()).map((operator) => ({
                  value: operator,
                  label: t(`builder.operator.${operator}`),
                }))}
                value={condition().operator}
                onChange={(event) => {
                  const operator = operatorsFor(type()).find(
                    (candidate) => candidate === event.currentTarget.value,
                  );
                  props.edit((draft, about) => setCondition(draft, about, { operator }));
                }}
              />
              <Show
                when={type() === 'boolean'}
                fallback={
                  <Show
                    when={type() === 'number'}
                    fallback={
                      <TextField
                        name="condition.right"
                        label={t('builder.condition.right')}
                        value={String(condition().right)}
                        onInput={(event) => setRight(event.currentTarget.value)}
                      />
                    }
                  >
                    <NumberRight value={condition().right} onChange={setRight} />
                  </Show>
                }
              >
                <SelectField
                  name="condition.right"
                  label={t('builder.condition.right')}
                  options={[
                    { value: 'true', label: t('builder.value.yes') },
                    { value: 'false', label: t('builder.value.no') },
                  ]}
                  value={String(condition().right)}
                  onChange={(event) => setRight(event.currentTarget.value === 'true')}
                />
              </Show>

              <div class={styles.branches}>
                <h3 class={styles.cardTitle}>{t('builder.condition.then')}</h3>
                <NodeList
                  list="then"
                  draft={props.draft}
                  about={props.about}
                  edit={props.edit}
                  problems={props.problems}
                  addName="condition"
                  empty="builder.condition.emptyBranch"
                  titleOf={(n) => t('builder.condition.thenStep', { n })}
                  listName={t('builder.condition.then')}
                  level="h4"
                />
                <h3 class={styles.cardTitle}>{t('builder.condition.else')}</h3>
                <NodeList
                  list="else"
                  draft={props.draft}
                  about={props.about}
                  edit={props.edit}
                  problems={props.problems}
                  empty="builder.condition.emptyBranch"
                  titleOf={(n) => t('builder.condition.elseStep', { n })}
                  listName={t('builder.condition.else')}
                  level="h4"
                />
              </div>
              <div>
                <Button
                  variant="danger"
                  onClick={() => {
                    props.edit(removeCondition, true);
                    // The condition is gone, and so is the button: focus goes to the one that adds it back
                    queueMicrotask(() => section?.querySelector<HTMLElement>('button')?.focus());
                  }}
                >
                  {t('builder.condition.remove')}
                </Button>
              </div>
            </>
          );
        }}
      </Show>
    </section>
  );
}
