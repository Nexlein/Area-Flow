// Login screen, the public page the route guard leads to: email and password, and the server's refusal worded for the user.
import { A, useNavigate } from '@solidjs/router';
import { api, call } from '../../shared/api/client.ts';
import { toFormErrors } from '../../shared/api/formErrors.ts';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { session } from '../../shared/session/session.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { fieldText, Form } from '../../shared/ui/Form.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';
import styles from './Account.module.css';
import { createSubmit, EMAIL_RULES, EmailField, LoggedOutOnly } from './accountParts.tsx';

export function Login() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { failure, run } = createSubmit();

  const logIn = (event: SubmitEvent & { currentTarget: HTMLFormElement }) =>
    run(async () => {
      const form = event.currentTarget;
      const { token } = await call(
        api.POST('/auth/login', {
          body: { email: fieldText(form, 'email'), password: fieldText(form, 'password') },
        }),
      );
      session.start(token);
      navigate('/', { replace: true });
    });

  return (
    <LoggedOutOnly>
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
              email: EMAIL_RULES,
              password: { minLength: 'login.passwordMissing' },
            },
            fieldFallback: 'account.fieldInvalid',
          })}
        >
          <EmailField />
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
    </LoggedOutOnly>
  );
}
