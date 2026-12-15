// Select field of the clients: a native select inside a labelled Field, for a choice among a short, known list.
import { For, splitProps, type JSX } from 'solid-js';
import { Field } from './Field.tsx';
import styles from './Field.module.css';

export interface SelectOption {
  value: string;
  label: string;
  /** Language of the label when it differs from the page's, such as a language's own name (WCAG 3.1.2). */
  lang?: string;
}

export type SelectFieldProps = Omit<
  JSX.SelectHTMLAttributes<HTMLSelectElement>,
  'id' | 'children'
> & {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  options: readonly SelectOption[];
};

export function SelectField(props: SelectFieldProps) {
  const [field, select] = splitProps(props, [
    'label',
    'hint',
    'error',
    'required',
    'options',
    'value',
    'class',
  ]);

  return (
    <Field
      label={field.label}
      hint={field.hint}
      error={field.error}
      required={field.required}
      name={select.name}
    >
      {(control) => (
        <select
          {...select}
          {...control}
          class={[styles.control, field.class].filter(Boolean).join(' ')}
        >
          <For each={field.options}>
            {(option) => (
              // `selected` per option rather than `value` on the select: it holds whatever order the DOM is built in
              <option
                value={option.value}
                lang={option.lang}
                selected={option.value === field.value}
              >
                {option.label}
              </option>
            )}
          </For>
        </select>
      )}
    </Field>
  );
}
