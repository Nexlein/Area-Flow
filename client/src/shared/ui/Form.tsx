// Form of the clients: submits without reloading, is busy until the submit settles, then moves focus to the errors it is given.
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
  /** Moves focus to the field with this name, or to the nearest enclosing place that has an id (`steps.0.id` → `steps.0`). */
  focusField: (name: string) => void;
}

const FormContext = createContext<FormContextValue>();

/** The form around a component, if any: fields read their error from it, submit buttons their busy state. */
export function useFormContext(): FormContextValue | undefined {
  return useContext(FormContext);
}

export function Form(props: FormProps) {
  const [local, rest] = splitProps(props, ['onSubmit', 'errors', 'children']);
  const { t } = useI18n();
  const formId = createUniqueId();
  const titleId = `${formId}-summary`;
  const errors = () => local.errors ?? [];
  const [busy, setBusy] = createSignal(false);
  let summary: HTMLDivElement | undefined;

  const context: FormContextValue = {
    busy,
    fieldId: (name) => `${formId}-${name}`,
    errorFor: (name) => errors().find((error) => error.field === name)?.message,
    focusField: (name) => {
      // An error about a place without a control of its own (a node's type) leads to the nearest place that has one
      for (
        let at = name;
        at !== '';
        at = at.includes('.') ? at.slice(0, at.lastIndexOf('.')) : ''
      ) {
        const element = document.getElementById(`${formId}-${at}`);
        if (element) {
          element.focus();
          return;
        }
      }
    },
  };

  async function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    setBusy(true);
    try {
      await local.onSubmit(event);
    } finally {
      setBusy(false);
    }
    // Errors that answer a submit take focus, so screen readers read them and keyboard users start from them;
    // errors that change otherwise, such as their text after a language switch, leave focus where it is
    if (errors().length > 0) summary?.focus();
  }

  return (
    <FormContext.Provider value={context}>
      <form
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
        <Show when={errors().length > 0}>
          <div
            ref={summary}
            class={styles.summary}
            role="group"
            aria-labelledby={titleId}
            tabIndex={-1}
          >
            <h2 id={titleId} class={styles.summaryTitle}>
              {t('ui.form.errorSummary')}
            </h2>
            <ul class={styles.summaryList}>
              <For each={errors()}>
                {(error) => (
                  <li>
                    <Show when={error.field} fallback={error.message}>
                      {(field) => (
                        <a
                          href={`#${context.fieldId(field())}`}
                          onClick={(event) => {
                            // Focus the field without touching the URL, which a router may own
                            event.preventDefault();
                            context.focusField(field());
                          }}
                        >
                          {error.message}
                        </a>
                      )}
                    </Show>
                  </li>
                )}
              </For>
            </ul>
          </div>
        </Show>
        {local.children}
      </form>
    </FormContext.Provider>
  );
}
