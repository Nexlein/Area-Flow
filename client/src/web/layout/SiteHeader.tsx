// Banner of the web client: the brand as a way home, the language picker, and the links to the screens and logout when someone is logged in.
import { A } from '@solidjs/router';
import { Show } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { LanguageSwitcher } from '../../shared/ui/LanguageSwitcher.tsx';
import styles from './SiteHeader.module.css';

export type SiteHeaderProps = {
  /** Given only while someone is logged in: it shows the logout button. */
  onLogOut?: (() => void) | undefined;
};

export function SiteHeader(props: SiteHeaderProps) {
  const { t } = useI18n();

  return (
    <header class={styles.header}>
      <div class={styles.inner}>
        <A href="/" class={styles.brand}>
          Area-Flow
        </A>
        <div class={styles.tools}>
          <div class={styles.language}>
            <LanguageSwitcher />
          </div>
          <Show when={props.onLogOut}>
            <nav aria-label={t('app.nav')} class={styles.nav}>
              <A href="/workflows">{t('nav.workflows')}</A>
              <A href="/services">{t('app.services')}</A>
            </nav>
            <Button variant="secondary" onClick={() => props.onLogOut?.()}>
              {t('app.logout')}
            </Button>
          </Show>
        </div>
      </div>
    </header>
  );
}
