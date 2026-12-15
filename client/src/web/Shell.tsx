// Frame around every screen: skip link, language picker and logout, and focus moved to the new screen on each route change.
import { A, useLocation, useNavigate, type RouteSectionProps } from '@solidjs/router';
import { createEffect, on, Show } from 'solid-js';
import { useI18n } from '../shared/i18n/i18n.tsx';
import { session } from '../shared/session/session.ts';
import { Button } from '../shared/ui/Button.tsx';
import { LanguageSwitcher } from '../shared/ui/LanguageSwitcher.tsx';

export function Shell(props: RouteSectionProps) {
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();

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
      <header>
        <LanguageSwitcher />
        <Show when={session.isLoggedIn()}>
          <nav aria-label={t('nav.workflows')}>
            <A href="/workflows">{t('nav.workflows')}</A>
          </nav>
          <Button
            variant="secondary"
            onClick={() => {
              session.end();
              navigate('/login');
            }}
          >
            {t('app.logout')}
          </Button>
        </Show>
      </header>
      {props.children}
    </>
  );
}
