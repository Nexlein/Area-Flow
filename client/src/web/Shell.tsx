// Frame around every screen: skip link, language picker, links to the screens and logout, and focus moved to the new screen on each route change.
import { A, useLocation, useNavigate, type RouteSectionProps } from '@solidjs/router';
import { createEffect, on, Show } from 'solid-js';
import { api, call } from '../shared/api/client.ts';
import { useI18n } from '../shared/i18n/i18n.tsx';
import { session } from '../shared/session/session.ts';
import { Button } from '../shared/ui/Button.tsx';
import { LanguageSwitcher } from '../shared/ui/LanguageSwitcher.tsx';
import styles from './Shell.module.css';

export function Shell(props: RouteSectionProps) {
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  // The device forgets the session at once, so a slow or hung network never leaves someone logged in; then the server
  // is asked to revoke it, so a copy of the token is dead too. That call carries its own copy (the session no longer
  // has one) and is not awaited
  function logOut() {
    const token = session.token();
    session.end();
    navigate('/login');
    if (token === null) return;
    call(api.POST('/auth/logout', { headers: { Authorization: `Bearer ${token}` } })).catch(() => {
      // Nothing to show: the session already ended on this device, and expires on the server by itself
    });
  }

  // A single-page app does not reload, so a screen reader would not notice the new page: focus its main landmark (WCAG 2.4.3)
  createEffect(
    on(
      () => location.pathname,
      () => document.getElementById('main')?.focus(),
      { defer: true },
    ),
  );

  return (
    <>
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
      <header class={styles.header}>
        <div class={styles.language}>
          <LanguageSwitcher />
        </div>
        <Show when={session.isLoggedIn()}>
          <nav aria-label={t('app.nav')} class={styles.nav}>
            <A href="/services">{t('app.services')}</A>
          </nav>
          <Button variant="secondary" onClick={logOut}>
            {t('app.logout')}
          </Button>
        </Show>
      </header>
      {props.children}
    </>
  );
}
