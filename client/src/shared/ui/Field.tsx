// Labelled form field of the clients: ties a label, a hint and an error message to one control, so they are read together.
import { createUniqueId, Show, type JSX } from 'solid-js';
import { useI18n } from '../i18n/i18n.tsx';
import styles from './Field.module.css';
import { useFormContext } from './Form.tsx';

/** What the control must spread on itself: its id for the label, its description and its validity. */
export interface FieldControlProps {
  readonly id: string;
  readonly required: boolean | undefined;
  readonly 'aria-describedby': string | undefined;
  readonly 'aria-invalid': true | undefined;
}

export interface FieldProps {
  label: string;
  /** Format or purpose of the value, shown under the label. */
  hint?: string | undefined;
  /** What is wrong and how to fix it; the field turns invalid while it is set. */
  error?: string | undefined;
  required?: boolean | undefined;
  /** The control's `name`: inside a Form, the field shows the form's error for that name. */
  name?: string | undefined;
  /** Renders the control; it must spread the given props so the label, hint and error point at it. */
  children: (control: FieldControlProps) => JSX.Element;
}

export function Field(props: FieldProps) {
  const { t } = useI18n();
  const form = useFormContext();
  // A name can change while the field lives (the builder's names are paths, which move with their node): the id, the
  // error and the links between them follow it
  const fallbackId = createUniqueId();
  const id = () => (form && props.name ? form.fieldId(props.name) : fallbackId);
  const hintId = () => `${id()}-hint`;
  const errorId = () => `${id()}-error`;
  const error = () => props.error ?? (props.name ? form?.errorFor(props.name) : undefined);

  // Getters keep the props reactive once the control spreads them
  const control: FieldControlProps = {
    get id() {
      return id();
    },
    get required() {
      return props.required;
    },
    get 'aria-describedby'() {
      return [props.hint && hintId(), error() && errorId()].filter(Boolean).join(' ') || undefined;
    },
    get 'aria-invalid'() {
      return error() ? true : undefined;
    },
  };

  return (
    <div class={styles.field} data-invalid={error() ? '' : undefined}>
      <label for={id()} class={styles.label}>
        {props.label}
        <Show when={props.required}>
          {/* Hidden from screen readers: they already announce the control as required */}{' '}
          <span class={styles.required} aria-hidden="true">
            {t('ui.field.required')}
          </span>
        </Show>
      </label>
      <Show when={props.hint}>
        <p id={hintId()} class={styles.hint}>
          {props.hint}
        </p>
      </Show>
      <Show when={error()}>
        <p id={errorId()} class={styles.error}>
          <span class="visually-hidden">{t('ui.field.errorPrefix')}</span> {error()}
        </p>
      </Show>
      {props.children(control)}
    </div>
  );
}
