// Registration screen: email and password in the account frame, then "check your inbox", worded the same whether or not the address was taken.
import { A } from '@solidjs/router';
import { createSignal, Show } from 'solid-js';
import { api, call } from '../../shared/api/client.ts';
import { toFormErrors } from '../../shared/api/formErrors.ts';
import { Button, buttonClass } from '../../shared/design/Button.tsx';
import { fieldText, Form } from '../../shared/design/Form.tsx';
import { TextField } from '../../shared/design/TextField.tsx';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { AccountFrame } from './account/AccountFrame.tsx';
import { createSubmit, EMAIL_RULES, LoggedOutOnly } from './account/accountParts.tsx';
import { ProviderButtons } from './account/ProviderButtons.tsx';
import styles from './Register.module.css';

export function Register() {
  const { t } = useI18n();
  const { failure, run } = createSubmit();
  // The address the link went to, once the server accepted the registration
  const [sentTo, setSentTo] = createSignal<string>();

  const register = (event: SubmitEvent & { currentTarget: HTMLFormElement }) =>
    run(async () => {
      const form = event.currentTarget;
      const email = fieldText(form, 'email');
      await call(
        api.POST('/auth/register', { body: { email, password: fieldText(form, 'password') } }),
      );
      setSentTo(email);
    });

  return (
    <LoggedOutOnly>
      {/* The same text whether the address was new or taken: the page never tells who has an account */}
      <AccountFrame
        title={sentTo() ? t('register.sentTitle') : t('register.title')}
        focusHeading={sentTo() !== undefined}
        lead={
          <Show
            when={sentTo()}
            fallback={
              <>
                {t('register.haveAccount')} <A href="/login">{t('register.toLogin')}</A>
              </>
            }
          >
            {(email) => t('register.sent', { email: email() })}
          </Show>
        }
      >
        <Show
          when={sentTo() === undefined}
          fallback={
            <A href="/login" class={`${buttonClass('primary')} ${styles.next}`}>
              {t('register.toLogin')}
            </A>
          }
        >
          <Form
            aria-label={t('register.title')}
            onSubmit={register}
            errors={toFormErrors(failure(), t, {
              codes: { MAIL_UNAVAILABLE: 'register.MAIL_UNAVAILABLE' },
              // The rules are the server's: the screen only words what it reports
              fields: {
                email: EMAIL_RULES,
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
          <ProviderButtons />
        </Show>
      </AccountFrame>
    </LoggedOutOnly>
  );
}
