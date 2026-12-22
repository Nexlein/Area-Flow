// The one navigation bar of the web client, the same on every page: the brand on the left, the main pages in the middle
// once logged in, and the theme button with Log in or Log out always on the right.
import { A, useNavigate } from '@solidjs/router';
import { Show } from 'solid-js';
import { api, call } from '../../shared/api/client.ts';
import { Button, buttonClass } from '../../shared/design/Button.tsx';
import { NavBar } from '../../shared/design/NavBar.tsx';
import { ThemeToggle } from '../../shared/design/ThemeToggle.tsx';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { session } from '../../shared/session/session.ts';
import { APP_HOME } from './account/accountParts.tsx';

export function SiteBar() {
  const { t } = useI18n();
  const navigate = useNavigate();

  function logOut(): void {
    const token = session.token();
    // This device forgets the session first, so logging out works even with the server down
    session.end();
    navigate('/login');
    if (token === null) return;
    // Then the server revokes it, so a copied token stops working too; nothing waits for its answer
    call(api.POST('/auth/logout', { headers: { Authorization: `Bearer ${token}` } })).catch(() => {
      // Nothing to show: the session already ended here, and expires on the server by itself
    });
  }

  return (
    <NavBar
      label={t('app.nav')}
      brand="Area-Flow"
      links={session.isLoggedIn() ? [{ href: APP_HOME, label: t('nav.workflows') }] : []}
      actions={
        <>
          <ThemeToggle />
          <Show
            when={session.isLoggedIn()}
            fallback={
              <A href="/login" class={buttonClass('glass')}>
                {t('login.title')}
              </A>
            }
          >
            <Button variant="glass" onClick={logOut}>
              {t('app.logout')}
            </Button>
          </Show>
        </>
      }
    />
  );
}
