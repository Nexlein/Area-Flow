// Email confirmation screen, opened from the emailed link: confirms only on a press, since mail scanners open links on their own.
// A scanner that ran the confirmation would spend the single-use link, and its owner would then find it dead.
import { A, useSearchParams } from '@solidjs/router';
import { createSignal, Match, Switch } from 'solid-js';
import { api, call } from '../../shared/api/client.ts';
import { toRequestError } from '../../shared/api/errors.ts';
import { toFormErrors } from '../../shared/api/formErrors.ts';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Form } from '../../shared/ui/Form.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import styles from './Account.module.css';

export function Confirm() {
  const { t } = useI18n();
  const [params] = useSearchParams<{ token: string }>();
  const token = (): string => params.token ?? '';
  // A link without a token is as dead as an expired one: no request can save it
  const [outcome, setOutcome] = createSignal<'pending' | 'done' | 'invalid'>(
    token() === '' ? 'invalid' : 'pending',
  );
  // Anything else (network, server down) stays on the form, so the same link can be tried again
  const [failure, setFailure] = createSignal<unknown>();

  async function confirm() {
    try {
      await call(api.POST('/auth/confirm', { body: { token: token() } }));
      setFailure(undefined);
      setOutcome('done');
    } catch (error) {
      if (toRequestError(error).code === 'CONFIRMATION_INVALID') setOutcome('invalid');
      else setFailure(error);
    }
  }

  return (
    <Page title={t('confirm.title')}>
      <Switch>
        <Match when={outcome() === 'done'}>
          <Alert tone="success" title={t('confirm.doneTitle')}>
            <p>{t('confirm.done')}</p>
          </Alert>
          <p class={styles.aside}>
            <A href="/login">{t('confirm.toLogin')}</A>
          </p>
        </Match>
        <Match when={outcome() === 'invalid'}>
          <Alert tone="error" title={t('confirm.invalidTitle')}>
            <p>{t('confirm.invalid')}</p>
          </Alert>
          <p class={styles.aside}>
            <A href="/register">{t('confirm.toRegister')}</A>
          </p>
        </Match>
        <Match when={outcome() === 'pending'}>
          <p class={styles.intro}>{t('confirm.intro')}</p>
          <Form
            class={styles.form}
            aria-label={t('confirm.title')}
            onSubmit={confirm}
            errors={toFormErrors(failure(), t, { fieldFallback: 'account.fieldInvalid' })}
          >
            <Button type="submit">{t('confirm.submit')}</Button>
          </Form>
        </Match>
      </Switch>
    </Page>
  );
}
