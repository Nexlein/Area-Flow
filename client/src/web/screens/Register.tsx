// Registration screen: email and password, then "check your inbox", worded the same whether or not the address was taken.
import { A, Navigate } from '@solidjs/router';
import { createSignal, Show } from 'solid-js';
import { api, call } from '../../shared/api/client.ts';
import { toFormErrors } from '../../shared/api/formErrors.ts';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { session } from '../../shared/session/session.ts';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { fieldText, Form } from '../../shared/ui/Form.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';
import styles from './Account.module.css';

export function Register() {
  const { t } = useI18n();
  const [failure, setFailure] = createSignal<unknown>();
  // The address the link went to, once the server accepted the registration
  const [sentTo, setSentTo] = createSignal<string>();

  async function register(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    const form = event.currentTarget;
    const email = fieldText(form, 'email');
    try {
      await call(
        api.POST('/auth/register', { body: { email, password: fieldText(form, 'password') } }),
      );
      setFailure(undefined);
      setSentTo(email);
    } catch (error) {
      setFailure(error);
    }
  }

  return (
    <Show when={!session.isLoggedIn()} fallback={<Navigate href="/" />}>
      <Page title={t('register.title')}>
        <Show
          when={sentTo()}
          fallback={
            <>
              <p class={styles.intro}>{t('register.intro')}</p>
              <Form
                class={styles.form}
                aria-label={t('register.title')}
                onSubmit={register}
                errors={toFormErrors(failure(), t, {
                  codes: { MAIL_UNAVAILABLE: 'register.MAIL_UNAVAILABLE' },
                  // The rules are the server's: the screen only words what it reports
                  fields: {
                    email: { format: 'account.emailInvalid' },
                    password: {
                      minLength: 'register.passwordTooShort',
                      maxLength: 'register.passwordTooLong',
                    },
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
                  hint={t('register.passwordHint')}
                  autocomplete="new-password"
                  required
                />
                <Button type="submit">{t('register.submit')}</Button>
              </Form>
            </>
          }
        >
          {(email) => (
            <Alert tone="success" title={t('register.sentTitle')}>
              <p>{t('register.sent', { email: email() })}</p>
            </Alert>
          )}
        </Show>
        <p class={styles.aside}>
          {t('register.haveAccount')} <A href="/login">{t('register.toLogin')}</A>
        </p>
      </Page>
    </Show>
  );
}
