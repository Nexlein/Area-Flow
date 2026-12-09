// On/off switch of the clients: a native checkbox exposed as a switch, showing the state its owner holds, not its own.
import { createUniqueId, Show } from 'solid-js';
import styles from './Toggle.module.css';

export interface ToggleProps {
  label: string;
  /** What turning it on does, shown under the label. */
  hint?: string;
  checked: boolean;
  /** Receives the requested state; the switch moves only once `checked` follows, so a refused change shows as refused. */
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
}

export function Toggle(props: ToggleProps) {
  const id = createUniqueId();
  const hintId = `${id}-hint`;

  return (
    <div class={styles.toggle}>
      {/* A checkbox keeps native keyboard, form and label behaviour; the role makes it read as on/off */}
      <input
        id={id}
        class={styles.input}
        type="checkbox"
        role="switch"
        name={props.name}
        checked={props.checked}
        disabled={props.disabled}
        aria-describedby={props.hint ? hintId : undefined}
        onChange={(event) => {
          const input = event.currentTarget;
          props.onChange(input.checked);
          // Back to what the owner holds: the new state if it accepted the change at once, the old one otherwise
          input.checked = props.checked;
        }}
      />
      <label for={id} class={styles.label}>
        {props.label}
      </label>
      <Show when={props.hint}>
        <p id={hintId} class={styles.hint}>
          {props.hint}
        </p>
      </Show>
    </div>
  );
}
