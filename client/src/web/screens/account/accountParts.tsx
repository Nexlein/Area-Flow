// Pieces the account screens share: the logged-out guard, the server's rules on an email worded for the user, and a submit that keeps its failure.
import { Navigate } from '@solidjs/router';
import { createSignal, Show, type ParentProps } from 'solid-js';
import type { PlainMessageKey } from '../../../shared/i18n/i18n.tsx';
import { session } from '../../../shared/session/session.ts';

/** Where a logged-in person lands: after logging in, or on an account page they no longer need. */
export const APP_HOME = '/workflows';

/** Register and login: someone already logged in has nothing to do there, so they go to their workflows. */
export function LoggedOutOnly(props: ParentProps) {
  return (
    <Show when={!session.isLoggedIn()} fallback={<Navigate href={APP_HOME} />}>
      {props.children}
    </Show>
  );
}

/** The server's rules on an email address (`format`, `maxLength`), worded for the user: for `toFormErrors`' `fields`. */
export const EMAIL_RULES: Readonly<Record<string, PlainMessageKey>> = {
  format: 'account.emailInvalid',
  maxLength: 'account.emailTooLong',
};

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
