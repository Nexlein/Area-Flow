// Login screen, the public page the route guard leads to: email and password, and the server's refusal worded for the user.
import { A, Navigate, useNavigate } from '@solidjs/router';
import { createSignal, Show } from 'solid-js';
import { api, call } from '../../shared/api/client.ts';
import { toFormErrors } from '../../shared/api/formErrors.ts';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { session } from '../../shared/session/session.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { fieldText, Form } from '../../shared/ui/Form.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';
import styles from './Account.module.css';

export function Login() {
  const { t } = useI18n();
  const navigate = useNavigate();
  // The failure itself, not its text: the texts are built at render time and follow a language switch
  const [failure, setFailure] = createSignal<unknown>();

  async function logIn(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    const form = event.currentTarget;
    try {
      const { token } = await call(
        api.POST('/auth/login', {
          body: { email: fieldText(form, 'email'), password: fieldText(form, 'password') },
        }),
      );
      setFailure(undefined);
      session.start(token);
      navigate('/', { replace: true });
    } catch (error) {
      setFailure(error);
    }
  }

  return (
    // Someone already logged in has nothing to do here
    <Show when={!session.isLoggedIn()} fallback={<Navigate href="/" />}>
      <Page title={t('login.title')}>
        <p class={styles.intro}>{t('login.intro')}</p>
        <Form
          class={styles.form}
          aria-label={t('login.title')}
          onSubmit={logIn}
          errors={toFormErrors(failure(), t, {
            // The server never says which of the two is wrong, so neither does the screen
            codes: {
              INVALID_CREDENTIALS: 'login.INVALID_CREDENTIALS',
              EMAIL_NOT_CONFIRMED: 'login.EMAIL_NOT_CONFIRMED',
            },
            fields: {
              email: { format: 'account.emailInvalid' },
              password: { minLength: 'login.passwordMissing' },
            },
            fieldFallback: 'account.fieldInvalid',
          })}
        >
          <TextField
            name="email"
            type="email"
            label={t('account.email')}
            autocomplete="email"
            required
          />
          <TextField
            name="password"
            type="password"
            label={t('account.password')}
            autocomplete="current-password"
            required
          />
          <Button type="submit">{t('login.submit')}</Button>
        </Form>
        <p class={styles.aside}>
          {t('login.noAccount')} <A href="/register">{t('login.toRegister')}</A>
        </p>
      </Page>
    </Show>
  );
}
