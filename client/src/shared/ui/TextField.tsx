// Text field of the clients: a native input inside a labelled Field, for names, emails, passwords and URLs.
import { splitProps, type JSX } from 'solid-js';
import { Field } from './Field.tsx';
import styles from './Field.module.css';

export type TextFieldProps = Omit<
  JSX.InputHTMLAttributes<HTMLInputElement>,
  'id' | 'type' | 'children'
> & {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  type?: 'text' | 'email' | 'number' | 'password' | 'search' | 'tel' | 'url';
};

export function TextField(props: TextFieldProps) {
  const [field, input] = splitProps(props, ['label', 'hint', 'error', 'required', 'type', 'class']);

  return (
    <Field
      label={field.label}
      hint={field.hint}
      error={field.error}
      required={field.required}
      name={input.name}
    >
      {(control) => (
        <input
          {...input}
          {...control}
          type={field.type ?? 'text'}
          class={[styles.control, field.class].filter(Boolean).join(' ')}
        />
      )}
    </Field>
  );
}
