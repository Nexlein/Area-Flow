// Login screen: email and password in the account frame, the server's refusal worded for the user, and the session started on success.
import { A, useNavigate } from '@solidjs/router';
import { api, call } from '../../shared/api/client.ts';
import { toFormErrors } from '../../shared/api/formErrors.ts';
import { Button } from '../../shared/design/Button.tsx';
import { fieldText, Form } from '../../shared/design/Form.tsx';
import { TextField } from '../../shared/design/TextField.tsx';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { session } from '../../shared/session/session.ts';
import { AccountFrame } from './account/AccountFrame.tsx';
import { APP_HOME, createSubmit, EMAIL_RULES, LoggedOutOnly } from './account/accountParts.tsx';
import { ProviderButtons } from './account/ProviderButtons.tsx';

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
      // Replace: Back from the workflows does not return to a login form the user no longer needs
      navigate(APP_HOME, { replace: true });
    });

  return (
    <LoggedOutOnly>
      <AccountFrame
        title={t('login.title')}
        lead={
          <>
            {t('login.noAccount')} <A href="/register">{t('login.toRegister')}</A>
          </>
        }
      >
        <Form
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
        <ProviderButtons />
      </AccountFrame>
    </LoggedOutOnly>
  );
}
