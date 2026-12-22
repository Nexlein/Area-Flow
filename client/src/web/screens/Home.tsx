// Front page of the web client: one sky hero with the site's bar, what Area-Flow does, and the way in, then the footer.
import { A } from '@solidjs/router';
import { createEffect } from 'solid-js';
import { buttonClass } from '../../shared/design/Button.tsx';
import { Surface } from '../../shared/design/Surface.tsx';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import styles from './Home.module.css';
import { ServiceTracks } from './ServiceTracks.tsx';
import { SiteBar } from './SiteBar.tsx';
import { SiteFooter } from './SiteFooter.tsx';

export function Home() {
  const { t } = useI18n();

  createEffect(() => {
    document.title = 'Area-Flow';
  });

  return (
    <div class={styles.page}>
      <Surface tone="sky" class={styles.sky}>
        <ServiceTracks />
        {/* The banner landmark holds the bar; the skip link of the Shell jumps past it to #main */}
        <header class={styles.above}>
          <SiteBar />
        </header>
        <main id="main" tabIndex={-1} class={[styles.hero, styles.above].join(' ')}>
          <h1 class={styles.title}>{t('home.title')}</h1>
          <p class={styles.lead}>{t('home.lead')}</p>
          <A href="/register" class={buttonClass('primary')}>
            {t('home.start')}
          </A>
        </main>
      </Surface>
      <SiteFooter />
    </div>
  );
}
