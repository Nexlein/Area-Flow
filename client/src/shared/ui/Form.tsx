// Form of the clients: submits without reloading, is busy until the submit settles, then moves focus to the first error it is given.
import {
  createContext,
  createSignal,
  createUniqueId,
  For,
  onCleanup,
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
  /** The id of the field with this name: stable, so the form finds the field from the name an error gives. */
  fieldId: (name: string) => string;
  errorFor: (name: string) => string | undefined;
  /** A field calls it once rendered: its error then shows on it, not in the summary. */
  registerField: (name: string) => void;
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
  const [fields, setFields] = createSignal<ReadonlySet<string>>(new Set());
  // A field's error shows on its field alone. The summary above the form holds the rest: errors about the whole form,
  // and errors whose field has no input here (a server rule on a value the form builds, such as a workflow's steps),
  // which would otherwise be shown nowhere
  const summaryErrors = () =>
    errors().filter((error) => error.field === undefined || !fields().has(error.field));
  const [busy, setBusy] = createSignal(false);
  let form: HTMLFormElement | undefined;
  let summary: HTMLDivElement | undefined;

  const context: FormContextValue = {
    busy,
    fieldId: (name) => `${formId}-${name}`,
    errorFor: (name) => errors().find((error) => error.field === name)?.message,
    registerField: (name) => {
      setFields((names) => new Set(names).add(name));
      onCleanup(() =>
        setFields((names) => {
          const rest = new Set(names);
          rest.delete(name);
          return rest;
        }),
      );
    },
  };

  async function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    setBusy(true);
    try {
      await local.onSubmit(event);
    } finally {
      setBusy(false);
    }
    // Errors that answer a submit take focus, so screen readers read them and keyboard users start from them:
    // the first invalid field, which reads its error with its label, else the summary.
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
        // Errors on the fields and in the summary replace the browser's validation bubbles, which differ per browser and
        // vanish too soon
        noValidate
        aria-busy={busy() ? true : undefined}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy()) void submit(event);
        }}
      >
        <Show when={summaryErrors().length > 0}>
          <div
            ref={summary}
            class={styles.summary}
            role="group"
            aria-label={t('ui.form.errorSummary')}
            tabIndex={-1}
          >
            <For each={summaryErrors()}>
              {(error) => <p class={styles.summaryText}>{error.message}</p>}
            </For>
          </div>
        </Show>
        {local.children}
      </form>
    </FormContext.Provider>
  );
}
