// Message banner of the clients: its kind shown by colour, icon and a word read aloud, announced at once only for errors.
import { Show, type ParentProps } from 'solid-js';
import { useI18n } from '../i18n/i18n.tsx';
import styles from './Alert.module.css';
import { Icon } from './Icon.tsx';
import type { IconName } from './icons.ts';

export type AlertTone = 'info' | 'success' | 'warning' | 'error';

export type AlertProps = ParentProps<{
  tone: AlertTone;
  /** A short summary above the message, for longer messages. */
  title?: string;
}>;

// The shape, not only the colour, tells the kind
const toneIcons: Record<AlertTone, IconName> = {
  info: 'info-circle',
  success: 'check-circle',
  warning: 'alert-triangle',
  error: 'x-circle',
};

export function Alert(props: AlertProps) {
  const { t } = useI18n();

  return (
    // `alert` interrupts the screen reader: kept for errors; the rest waits its turn as `status`
    <div
      class={`${styles.alert} ${styles[props.tone]}`}
      role={props.tone === 'error' ? 'alert' : 'status'}
    >
      <span class={styles.icon}>
        <Icon name={toneIcons[props.tone]} />
      </span>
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
