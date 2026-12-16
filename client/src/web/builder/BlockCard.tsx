// A trigger or a step on the stack: a card with only its Service and the Action chosen, and a link to the page where the rest is filled in.
import { A } from '@solidjs/router';
import { For, Show, untrack } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { kindOf, titleOf } from './blockInfo.ts';
import { useBuilder } from './BuilderContext.ts';
import { localized, nodesOfKind } from './catalogue.ts';
import { blockElementId } from './focus.ts';
import { nodeOf } from './model.ts';
import { saveErrorKey } from './saveErrors.ts';
import { ServiceLogo } from './ServiceLogo.tsx';
import styles from './Builder.module.css';

export function BlockCard(props: { id: string }) {
  const builder = useBuilder();
  const { t, locale } = useI18n();
  // The id of a block never changes: the lists that hold blocks are keyed by it
  const id = untrack(() => props.id);
  const titleId = `${blockElementId(id)}-title`;

  const node = () => nodeOf(builder.draft(), id);
  const title = () => titleOf(builder.draft(), id, t);
  const service = () =>
    builder.about.services.find((candidate) => candidate.id === node()?.service);
  const action = () => {
    const current = service();
    const declared = current
      ? nodesOfKind(current, kindOf(id)).find((candidate) => candidate.id === node()?.type)
      : undefined;
    if (declared) return localized(declared.label, locale());
    // A Service with no Action yet: say what is left to do
    return current ? t('builder.card.action.empty') : undefined;
  };

  return (
    <Show when={node()}>
      <section id={blockElementId(id)} class={styles.block} aria-labelledby={titleId} tabIndex={-1}>
        <div class={styles.cardMain}>
          <Show when={service()}>
            {(current) => <ServiceLogo id={current().id} name={current().name} />}
          </Show>
          <div class={styles.cardText}>
            <h2 id={titleId} class={styles.cardTitle}>
              {/* The link covers the whole card; its name is the block's place, then the Service */}
              <A href={builder.blockPath(id)} class={styles.cardLink}>
                <span class={styles.srOnly}>{title()}: </span>
                {service()?.name ?? t('builder.service.choose')}
              </A>
            </h2>
            <Show when={action()}>{(text) => <p class={styles.cardAction}>{text()}</p>}</Show>
          </div>
        </div>
        {/* The fields are on the block's page, so what is wrong with them is said here, where the stack shows it */}
        <For each={builder.errorsOf(id)}>
          {(error) => (
            <Alert tone="error">
              <p>{t(saveErrorKey(error.code))}</p>
            </Alert>
          )}
        </For>
      </section>
    </Show>
  );
}
