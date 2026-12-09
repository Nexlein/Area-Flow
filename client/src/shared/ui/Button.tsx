// Button of the clients: a native button with a visual variant, a type that never submits by accident, and a busy state.
import { splitProps, type JSX } from 'solid-js';
import styles from './Button.module.css';
import { useFormContext } from './Form.tsx';

export type ButtonProps = Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & {
  /** `primary` for the one main action of a screen, `danger` for an action that removes or disconnects. */
  variant?: 'primary' | 'secondary' | 'danger';
  /** While an action runs: the button keeps focus and its label, reports itself unavailable and ignores presses. */
  busy?: boolean;
  onClick?: (event: MouseEvent & { currentTarget: HTMLButtonElement }) => void;
};

export function Button(props: ButtonProps) {
  const [local, rest] = splitProps(props, [
    'variant',
    'busy',
    'onClick',
    'class',
    'type',
    'children',
  ]);
  const form = useFormContext();
  // A submit button is busy while its form is, so screens set `busy` once, on the Form
  const busy = () => local.busy ?? (local.type === 'submit' && (form?.busy() ?? false));

  return (
    <button
      {...rest}
      type={local.type ?? 'button'}
      class={[styles.button, styles[local.variant ?? 'primary'], local.class]
        .filter(Boolean)
        .join(' ')}
      // `aria-disabled` rather than `disabled`: a disabled button drops keyboard focus mid-action
      aria-disabled={busy() ? true : undefined}
      data-busy={busy() ? '' : undefined}
      onClick={(event) => {
        if (busy()) {
          event.preventDefault();
          return;
        }
        local.onClick?.(event);
      }}
    >
      {local.children}
    </button>
  );
}
