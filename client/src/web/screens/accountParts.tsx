// Pieces the account screens share: the logged-out guard, the email field and its texts, the submit that keeps its failure, and a result that takes focus.
import { Navigate } from '@solidjs/router';
import { createSignal, onMount, Show, type ParentProps } from 'solid-js';
import type { PlainMessageKey } from '../../shared/i18n/i18n.tsx';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { session } from '../../shared/session/session.ts';
import { TextField } from '../../shared/ui/TextField.tsx';
import styles from './Account.module.css';

/** Register and login: someone already logged in has nothing to do there, so they go home. */
export function LoggedOutOnly(props: ParentProps) {
  return (
    <Show when={!session.isLoggedIn()} fallback={<Navigate href="/" />}>
      {props.children}
    </Show>
  );
}

/** The server's rules on an email address (`format`, `maxLength`), worded for the user: for `toFormErrors`' `fields`. */
export const EMAIL_RULES: Readonly<Record<string, PlainMessageKey>> = {
  format: 'account.emailInvalid',
  maxLength: 'account.emailTooLong',
};

/** The email field, named `email` for `fieldText` and `EMAIL_RULES`. */
export function EmailField() {
  const { t } = useI18n();
  return (
    <TextField name="email" type="email" label={t('account.email')} autocomplete="email" required />
  );
}

/**
 * A form's submit: `run` awaits the action and keeps its failure, which the form turns into errors, until the next
 * success clears it. The failure is kept, not its text, so the texts are built at render and follow a language switch.
 */
export function createSubmit() {
  const [failure, setFailure] = createSignal<unknown>();
  async function run(action: () => Promise<void>): Promise<void> {
    try {
      await action();
      setFailure(undefined);
    } catch (error) {
      setFailure(error);
    }
  }
  return { failure, run };
}

/**
 * A result that replaces the button that was pressed ("check your inbox", "email confirmed"): it takes focus once
 * shown, so focus does not fall to the page and a screen reader reads it (WCAG 2.4.3). `focus={false}` for a result
 * shown on arrival, where focus stays with the page.
 */
export function Outcome(props: ParentProps<{ focus?: boolean }>) {
  let box: HTMLDivElement | undefined;
  onMount(() => {
    if (props.focus !== false) box?.focus();
  });
  return (
    <div ref={box} tabIndex={-1} class={styles.outcome}>
      {props.children}
    </div>
  );
}
