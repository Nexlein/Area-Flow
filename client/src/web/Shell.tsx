// Frame around every screen: skip link, banner, the screen itself and footer, and focus moved to the new screen on each route change.
import { useLocation, useNavigate, type RouteSectionProps } from '@solidjs/router';
import { createEffect, on } from 'solid-js';
import { api, call } from '../shared/api/client.ts';
import { useI18n } from '../shared/i18n/i18n.tsx';
import { session } from '../shared/session/session.ts';
import { SiteFooter } from './layout/SiteFooter.tsx';
import { SiteHeader } from './layout/SiteHeader.tsx';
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
      <SiteHeader onLogOut={session.isLoggedIn() ? logOut : undefined} />
      {/* The layout a screen picked fills this space, so the footer stays at the foot of a short screen */}
      <div class={styles.content}>{props.children}</div>
      <SiteFooter />
    </div>
  );
}
