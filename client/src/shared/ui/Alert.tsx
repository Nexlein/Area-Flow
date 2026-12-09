// Message banner of the clients: its kind shown by colour, icon and a word read aloud, announced at once only for errors.
import { Show, type JSX, type ParentProps } from 'solid-js';
import { useI18n } from '../i18n/i18n.tsx';
import styles from './Alert.module.css';

export type AlertTone = 'info' | 'success' | 'warning' | 'error';

export type AlertProps = ParentProps<{
  tone: AlertTone;
  /** A short summary above the message, for longer messages. */
  title?: string;
}>;

// Functions, not elements: a Solid element is one DOM node, which two alerts of the same tone cannot share
const icons: Record<AlertTone, () => JSX.Element> = {
  info: () => (
    <>
      <circle cx="10" cy="10" r="8" />
      <path d="M10 9v5M10 6.5v.01" />
    </>
  ),
  success: () => (
    <>
      <circle cx="10" cy="10" r="8" />
      <path d="m6.5 10.5 2.5 2.5 4.5-5" />
    </>
  ),
  warning: () => (
    <>
      <path d="M10 2.5 18 17H2z" />
      <path d="M10 8v4M10 14.5v.01" />
    </>
  ),
  error: () => (
    <>
      <circle cx="10" cy="10" r="8" />
      <path d="m7 7 6 6M13 7l-6 6" />
    </>
  ),
};

export function Alert(props: AlertProps) {
  const { t } = useI18n();

  return (
    // `alert` interrupts the screen reader: kept for errors; the rest waits its turn as `status`
    <div
      class={`${styles.alert} ${styles[props.tone]}`}
      role={props.tone === 'error' ? 'alert' : 'status'}
    >
      <svg class={styles.icon} viewBox="0 0 20 20" aria-hidden="true">
        {icons[props.tone]()}
      </svg>
      <div class={styles.body}>
        <span class="visually-hidden">{t(`ui.alert.${props.tone}`)}</span>{' '}
        <Show when={props.title}>
          <p class={styles.title}>{props.title}</p>
        </Show>
        <div>{props.children}</div>
      </div>
    </div>
  );
}
