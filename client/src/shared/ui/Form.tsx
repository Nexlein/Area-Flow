// Form of the clients: submits without reloading, is busy until the submit settles, then moves focus to the first error it is given.
import {
  createContext,
  createSignal,
  createUniqueId,
  For,
  Show,
  splitProps,
  useContext,
  type JSX,
} from 'solid-js';
import { useI18n } from '../i18n/i18n.tsx';
import styles from './Form.module.css';

export interface FormError {
  /** `name` of the field the error belongs to, unique within its form; leave it out for an error about the whole form. */
  field?: string;
  /** What is wrong and how to fix it, in the current language. */
  message: string;
}

export type FormProps = Omit<JSX.FormHTMLAttributes<HTMLFormElement>, 'onSubmit' | 'noValidate'> & {
  /**
   * Runs the submit, usually an API call. While its promise is pending the form is busy:
   * a new submission is ignored and the submit button shows it. Set `errors` before it settles.
   */
  onSubmit: (event: SubmitEvent & { currentTarget: HTMLFormElement }) => void | Promise<void>;
  /** The errors of the last submit, usually from the server's answer. */
  errors?: readonly FormError[] | undefined;
};

interface FormContextValue {
  busy: () => boolean;
  /** The id of the field with this name: stable, so the summary can link to it before the field is rendered. */
  fieldId: (name: string) => string;
  errorFor: (name: string) => string | undefined;
}

const FormContext = createContext<FormContextValue>();

/** The form around a component, if any: fields read their error from it, submit buttons their busy state. */
export function useFormContext(): FormContextValue | undefined {
  return useContext(FormContext);
}

/** The text of a field at submit, read in `onSubmit` from `event.currentTarget`; '' when the form has no such text field. */
export function fieldText(form: HTMLFormElement, name: string): string {
  const value = new FormData(form).get(name);
  return typeof value === 'string' ? value : '';
}

export function Form(props: FormProps) {
  const [local, rest] = splitProps(props, ['onSubmit', 'errors', 'children']);
  const { t } = useI18n();
  const formId = createUniqueId();
  const errors = () => local.errors ?? [];
  // A field's error shows on the field alone; only errors about the whole form get the box above it
  const formErrors = () => errors().filter((error) => error.field === undefined);
  const [busy, setBusy] = createSignal(false);
  let form: HTMLFormElement | undefined;
  let summary: HTMLDivElement | undefined;

  const context: FormContextValue = {
    busy,
    fieldId: (name) => `${formId}-${name}`,
    errorFor: (name) => errors().find((error) => error.field === name)?.message,
  };

  async function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    setBusy(true);
    try {
      await local.onSubmit(event);
    } finally {
      setBusy(false);
    }
    // Errors that answer a submit take focus, so screen readers read them and keyboard users start from them:
    // the first invalid field, which reads its error with its label, else the box of form errors.
    // Errors that change otherwise, such as their text after a language switch, leave focus where it is
    if (errors().length === 0) return;
    const invalid = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (invalid ?? summary)?.focus();
  }

  return (
    <FormContext.Provider value={context}>
      <form
        ref={form}
        {...rest}
        class={[styles.form, rest.class].filter(Boolean).join(' ')}
        // Our summary replaces the browser's validation bubbles, which differ per browser and vanish too soon
        noValidate
        aria-busy={busy() ? true : undefined}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy()) void submit(event);
        }}
      >
        <Show when={formErrors().length > 0}>
          <div
            ref={summary}
            class={styles.summary}
            role="group"
            aria-label={t('ui.form.errorSummary')}
            tabIndex={-1}
          >
            <For each={formErrors()}>
              {(error) => <p class={styles.summaryText}>{error.message}</p>}
            </For>
          </div>
        </Show>
        {local.children}
      </form>
    </FormContext.Provider>
  );
}
