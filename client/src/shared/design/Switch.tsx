// On/off switch of the design system: a native checkbox read as a switch, showing the state its owner holds, not its own.
import { createUniqueId } from 'solid-js';
import styles from './Switch.module.css';

export type SwitchProps = {
  /** Already translated: what it turns on, read with its state ("Mail to phone, on"). */
  label: string;
  /** For a switch whose label is already written beside it, such as a card's title: kept for screen readers only. */
  hideLabel?: boolean;
  checked: boolean;
  /** Receives the requested state; the switch moves only once `checked` follows, so a refused change shows as refused. */
  onChange: (checked: boolean) => void;
  /** While the change is being saved. */
  disabled?: boolean;
};

export function Switch(props: SwitchProps) {
  const id = createUniqueId();

  return (
    <span class={styles.switch}>
      {/* A checkbox keeps the native keyboard and label behaviour; the role makes it read as on or off */}
      <input
        id={id}
        class={styles.input}
        type="checkbox"
        role="switch"
        checked={props.checked}
        disabled={props.disabled}
        onChange={(event) => {
          const input = event.currentTarget;
          props.onChange(input.checked);
          // Back to what the owner holds: the new state if it took the change at once, the old one otherwise
          input.checked = props.checked;
        }}
      />
      <label for={id} class={props.hideLabel ? 'visually-hidden' : styles.label}>
        {props.label}
      </label>
    </span>
  );
}
