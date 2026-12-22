// Error box of the design system: something that failed, said at once to a screen reader, with an optional title and a way out inside.
import { Show, type ParentProps } from 'solid-js';
import { useI18n } from '../i18n/i18n.tsx';
import styles from './Alert.module.css';

export type AlertProps = ParentProps<{
  /** Already translated: a short summary above the message. */
  title?: string;
}>;

/** Only the error kind for now: the screens show no other; info or success come back when one does. */
export function Alert(props: AlertProps) {
  const { t } = useI18n();

  return (
    // `alert` interrupts the screen reader, which an error deserves
    <div class={styles.alert} role="alert">
      {/* The colour is not the only cue (WCAG 1.4.1): the word is read aloud and the edge marks it on screen */}
      <span class="visually-hidden">{t('ui.alert.error')} </span>
      <Show when={props.title}>
        <p class={styles.title}>{props.title}</p>
      </Show>
      <div class={styles.body}>{props.children}</div>
    </div>
  );
}
