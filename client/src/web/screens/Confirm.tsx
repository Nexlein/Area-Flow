// Email confirmation screen, opened from the emailed link: confirms only on a press, since mail scanners open links on their own.
// A scanner that ran the confirmation would spend the single-use link, and its owner would then find it dead.
import { A, useSearchParams } from '@solidjs/router';
import { createEffect, createSignal, Match, Switch } from 'solid-js';
import { api, call } from '../../shared/api/client.ts';
import { toRequestError } from '../../shared/api/errors.ts';
import { toFormErrors } from '../../shared/api/formErrors.ts';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Form } from '../../shared/ui/Form.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import styles from './Account.module.css';
import { createSubmit, Outcome } from './accountParts.tsx';

/** Answers that no retry of the same link can change: unknown, used or expired (410), or malformed (400). */
const DEAD_LINK = new Set(['CONFIRMATION_INVALID', 'VALIDATION_FAILED']);

export function Confirm() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  // Read once: the token leaves the URL with the outcome. Given twice, it is an array: no link the server sent
  const link = params.token;
  const token = typeof link === 'string' ? link : '';
  // A link without a usable token is as dead as an expired one: no request can save it
  const [outcome, setOutcome] = createSignal<'pending' | 'done' | 'invalid'>(
    token === '' ? 'invalid' : 'pending',
  );
  // Focus moves to an outcome the user's press led to, not to one shown on arrival
  const [pressed, setPressed] = createSignal(false);
  // Anything else (network, server down) stays on the form, so the same link can be tried again
  const { failure, run } = createSubmit();

  // Once the link has had its answer, Back or a reload shows the page without it, not a second refusal of a used link
  createEffect(() => {
    if (outcome() !== 'pending' && params.token !== undefined) {
      setParams({ token: undefined }, { replace: true });
    }
  });

  const confirm = () =>
    run(async () => {
      setPressed(true);
      try {
        await call(api.POST('/auth/confirm', { body: { token } }));
        setOutcome('done');
      } catch (error) {
        if (!DEAD_LINK.has(toRequestError(error).code)) throw error;
        setOutcome('invalid');
      }
    });

  return (
    <Page title={t('confirm.title')}>
      <Switch>
        <Match when={outcome() === 'done'}>
          <Outcome>
            <Alert tone="success" title={t('confirm.doneTitle')}>
              <p>{t('confirm.done')}</p>
            </Alert>
            <p class={styles.aside}>
              <A href="/login">{t('confirm.toLogin')}</A>
            </p>
          </Outcome>
        </Match>
        <Match when={outcome() === 'invalid'}>
          <Outcome focus={pressed()}>
            <Alert tone="error" title={t('confirm.invalidTitle')}>
              <p>{t('confirm.invalid')}</p>
            </Alert>
            {/* Someone back on a link they already used is confirmed: registering again would send no mail */}
            <p class={styles.aside}>
              {t('confirm.alreadyConfirmed')} <A href="/login">{t('confirm.toLogin')}</A>
            </p>
            <p class={styles.aside}>
              <A href="/register">{t('confirm.toRegister')}</A>
            </p>
          </Outcome>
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
