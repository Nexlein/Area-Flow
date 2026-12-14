// Frame around every screen: skip link, language picker and logout, and focus moved to the new screen on each route change.
import { useLocation, useNavigate, type RouteSectionProps } from '@solidjs/router';
import { createEffect, createSignal, on, Show } from 'solid-js';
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
  const [loggingOut, setLoggingOut] = createSignal(false);

  // The server revokes the session, so a copy of the token is dead too; the device forgets it even if that call fails,
  // so a lost network never leaves someone unable to log out
  async function logOut() {
    setLoggingOut(true);
    try {
      await call(api.POST('/auth/logout'));
    } catch {
      // Nothing to show: the session ends on this device all the same, and expires on the server in at most 7 days
    } finally {
      setLoggingOut(false);
      session.end();
      navigate('/login');
    }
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
          <Button variant="secondary" busy={loggingOut()} onClick={() => void logOut()}>
            {t('app.logout')}
          </Button>
        </Show>
      </header>
      {props.children}
    </>
  );
}
