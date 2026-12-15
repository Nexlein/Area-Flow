// Layout gallery of the web client: each page layout previewed as a real screen in a frame you can resize, with what it is for.
import { A } from '@solidjs/router';
import { For } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import styles from './LayoutGallery.module.css';

/** The layouts, each with its demo route: adding a layout there adds its preview here. */
const layouts = [
  { id: 'centered', path: '/layout/centered' },
  { id: 'list', path: '/layout/list' },
  { id: 'sidebar', path: '/layout/sidebar' },
] as const;

export function LayoutGallery() {
  const { t } = useI18n();

  return (
    <Page title={t('layouts.title')} width="wide">
      <p class={styles.intro}>{t('layouts.intro')}</p>

      <For each={layouts}>
        {(layout) => (
          <section class={styles.section} aria-labelledby={`layout-${layout.id}`}>
            <h2 id={`layout-${layout.id}`} class={styles.heading}>
              {t(`layouts.${layout.id}.name`)}
            </h2>
            <p class={styles.use}>{t(`layouts.${layout.id}.use`)}</p>
            {/* An iframe is its own window: the layout inside reacts to the frame's width, as it would on a device that wide */}
            <div class={styles.frame}>
              <iframe
                class={styles.preview}
                src={layout.path}
                title={t('layouts.frame', { name: t(`layouts.${layout.id}.name`) })}
                loading="lazy"
              />
            </div>
            <A href={layout.path}>{t('layouts.open')}</A>
          </section>
        )}
      </For>
    </Page>
  );
}
