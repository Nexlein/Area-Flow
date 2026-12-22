// Home of the design-system site: what the system is, then one tile per part, by group.
import { A } from '@solidjs/router';
import { createEffect, createUniqueId, For } from 'solid-js';
import { useI18n } from '../../../shared/i18n/i18n.tsx';
import styles from './designSystem.module.css';
import { groups, partLead, partPath, partTitle } from './parts.ts';

export function Overview() {
  const { t } = useI18n();

  createEffect(() => {
    document.title = `${t('ds.title')} – Area-Flow`;
  });

  return (
    <div class={styles.page}>
      <div class={styles.hero}>
        <h1 class={styles.display}>{t('ds.title')}</h1>
        <p class={styles.lead}>{t('ds.intro')}</p>
      </div>
      <For each={groups}>
        {(group) => {
          const id = createUniqueId();
          return (
            <section class={styles.specimen} aria-labelledby={id}>
              <h2 id={id} class={styles.specimenTitle}>
                {t(group.title)}
              </h2>
              <ul class={[styles.grid, styles.wideGrid].join(' ')}>
                <For each={group.slugs}>
                  {(slug) => (
                    <li>
                      <A href={partPath(slug)} class={styles.tile}>
                        <span class={styles.tileTitle}>{t(partTitle(slug))}</span>
                        <span class={styles.tileLead}>{t(partLead(slug))}</span>
                      </A>
                    </li>
                  )}
                </For>
              </ul>
            </section>
          );
        }}
      </For>
    </div>
  );
}
