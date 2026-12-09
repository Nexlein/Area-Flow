// Login screen, the public page the route guard leads to; the accounts feature (A2) replaces its body with the real sign-in form.
// Until the login endpoint exists, a development build offers a field for a session token, so protected screens can be tried.
import { Navigate, useNavigate } from '@solidjs/router';
import { Show } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { session } from '../../shared/session/session.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { Form } from '../../shared/ui/Form.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';

export function Login() {
  const { t } = useI18n();
  const navigate = useNavigate();

  return (
    // Someone already logged in has nothing to do here
    <Show when={!session.isLoggedIn()} fallback={<Navigate href="/" />}>
      <Page title={t('login.title')}>
        <p>{t('login.intro')}</p>
        {/* Compiled out of a production build: `import.meta.env.DEV` is a constant there */}
        <Show when={import.meta.env.DEV}>
          <Form
            aria-label={t('login.devTitle')}
            onSubmit={(event) => {
              const token = new FormData(event.currentTarget).get('token');
              if (typeof token === 'string' && token.trim() !== '') {
                session.start(token.trim());
                navigate('/');
              }
            }}
          >
            <TextField
              name="token"
              label={t('login.devToken')}
              hint={t('login.devHint')}
              required
            />
            <Button type="submit" variant="primary">
              {t('login.devSubmit')}
            </Button>
          </Form>
        </Show>
      </Page>
    </Show>
  );
}
