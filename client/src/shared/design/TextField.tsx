// Text field of the clients: a native input inside a labelled Field, for names, emails and passwords; a password can be shown.
import { createSignal, Show, splitProps, type JSX } from 'solid-js';
import { useI18n } from '../i18n/i18n.tsx';
import { Field } from './Field.tsx';
import styles from './Field.module.css';

export type TextFieldProps = Omit<
  JSX.InputHTMLAttributes<HTMLInputElement>,
  'id' | 'type' | 'children'
> & {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  type?: 'text' | 'email' | 'password';
};

export function TextField(props: TextFieldProps) {
  const [field, input] = splitProps(props, ['label', 'hint', 'error', 'required', 'type', 'class']);
  const { t } = useI18n();
  // Typing a password blind causes typos, most of all on a phone: it can be shown, then hidden again
  const [shown, setShown] = createSignal(false);
  const password = () => field.type === 'password';
  const word = () => (shown() ? t('ui.field.hide') : t('ui.field.show'));

  return (
    <Field
      label={field.label}
      hint={field.hint}
      error={field.error}
      required={field.required}
      name={input.name}
    >
      {(control) => (
        <div class={styles.box}>
          <input
            {...input}
            {...control}
            type={password() && shown() ? 'text' : (field.type ?? 'text')}
            class={[styles.control, field.class].filter(Boolean).join(' ')}
          />
          <Show when={password()}>
            <button
              type="button"
              class={styles.reveal}
              // Its name starts with its visible word, then says which field ("Show Password"): voice control users
              // say what they see (WCAG 2.5.3), and a screen reader knows what is shown
              aria-label={`${word()} ${field.label}`}
              onClick={() => setShown((value) => !value)}
            >
              {word()}
            </button>
          </Show>
        </div>
      )}
    </Field>
  );
}
