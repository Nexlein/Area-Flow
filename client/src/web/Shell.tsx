// Frame around every screen: the skip link, the screen itself, and focus moved to the new screen on each route change.
// The banner and footer come back with the v2 screens: the NavBar of the design system is the banner's base.
import { useLocation, type RouteSectionProps } from '@solidjs/router';
import { createEffect, on } from 'solid-js';
import { useI18n } from '../shared/i18n/i18n.tsx';
import styles from './Shell.module.css';

export function Shell(props: RouteSectionProps) {
  const { t } = useI18n();
  const location = useLocation();

  // A single-page app does not reload, so a screen reader would not notice the new page: focus its main landmark (WCAG 2.4.3)
  createEffect(
    on(
      () => location.pathname,
      () => document.getElementById('main')?.focus(),
      { defer: true },
    ),
  );

  return (
    <div class={styles.frame}>
      <a
        class="skip-link"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        {t('app.skipLink')}
      </a>
      {props.children}
    </div>
  );
}
