// Frame of the design-system site: a sidebar listing its parts by group, with the theme button, beside the open part, which is the page's main landmark.
import { A, type RouteSectionProps } from '@solidjs/router';
import { createUniqueId, For } from 'solid-js';
import { ThemeToggle } from '../../../shared/design/ThemeToggle.tsx';
import { useI18n } from '../../../shared/i18n/i18n.tsx';
import styles from './designSystem.module.css';
import { DS_PATH, groups, partPath, partTitle } from './parts.ts';

export function DesignSystemLayout(props: RouteSectionProps) {
  const { t } = useI18n();

  return (
    <div class={styles.layout}>
      <nav class={styles.sidebar} aria-label={t('ds.nav.label')}>
        {/* `end`: the overview is current only on its own address, not under every part */}
        <A href={DS_PATH} class={styles.home} activeClass={styles.current} end>
          {t('ds.title')}
        </A>
        <For each={groups}>
          {(group) => {
            // A list named by its group's title, not a heading: the open part's h1 stays the page's first heading
            const id = createUniqueId();
            return (
              <div class={styles.group}>
                <p id={id} class={styles.groupTitle}>
                  {t(group.title)}
                </p>
                <ul class={styles.links} aria-labelledby={id}>
                  <For each={group.slugs}>
                    {(slug) => (
                      <li>
                        <A
                          href={partPath(slug)}
                          class={styles.link}
                          activeClass={styles.current}
                          end
                        >
                          {t(partTitle(slug))}
                        </A>
                      </li>
                    )}
                  </For>
                </ul>
              </div>
            );
          }}
        </For>
        {/* Last, after the parts: every part can be checked in the other theme without leaving it */}
        <div class={styles.sideTheme}>
          <ThemeToggle />
        </div>
      </nav>
      {/* `id` and `tabIndex` let the shell's skip link and route changes move focus here */}
      <main id="main" tabIndex={-1} class={styles.main}>
        {props.children}
      </main>
    </div>
  );
}
