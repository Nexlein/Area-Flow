// The condition on the stack: a card saying what it checks, with a link to its page, and the two branches that follow, each its own stack of steps.
import { A } from '@solidjs/router';
import { For, Show } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { AddSlot } from './AddSlot.tsx';
import { actionLabel } from './blockInfo.ts';
import { BlockCard } from './BlockCard.tsx';
import { useBuilder } from './BuilderContext.ts';
import { localized } from './catalogue.ts';
import { blockElementId } from './focus.ts';
import { keysBefore } from './model.ts';
import { saveErrorKey } from './saveErrors.ts';
import styles from './Builder.module.css';

export function ConditionCard() {
  const builder = useBuilder();
  const { t, locale } = useI18n();
  const condition = () => builder.draft().condition;
  const titleId = `${blockElementId('condition')}-title`;

  /** "New email: Subject containing invoice", or what is left to choose. */
  const summary = () => {
    const current = condition();
    const key = keysBefore(builder.draft(), builder.about, 'condition').find(
      (candidate) => candidate.node === current?.left?.node && candidate.key === current?.left?.key,
    );
    if (!current || !key) return t('builder.condition.summary.empty');
    return t('builder.condition.summary', {
      value: t('builder.insert.option', {
        block: actionLabel(builder.draft(), builder.about, key.node, locale()),
        key: localized(key.label, locale()),
      }),
      operator: t(`builder.operator.${current.operator}`),
      right: String(current.right),
    });
  };

  return (
    <Show when={condition()}>
      {(current) => (
        <section
          id={blockElementId('condition')}
          class={styles.block}
          aria-labelledby={titleId}
          tabIndex={-1}
        >
          {/* Only this head is the link's card: the branches below hold cards and buttons of their own */}
          <div class={styles.cardHead}>
            <h2 id={titleId} class={styles.cardTitle}>
              <A href={builder.blockPath('condition')} class={styles.cardLink}>
                {t('builder.condition')}
              </A>
            </h2>
            <p class={styles.cardAction}>{summary()}</p>
            <For each={builder.errorsOf('condition')}>
              {(error) => (
                <Alert tone="error">
                  <p>{t(saveErrorKey(error.code))}</p>
                </Alert>
              )}
            </For>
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
                          <BlockCard id={id} />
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
