// Button of the design system: a native button in the looks the screens use, which never submits by accident and can be busy.
import { splitProps, type JSX } from 'solid-js';
import styles from './Button.module.css';
import { useFormContext } from './Form.tsx';

/**
 * `primary`: the one main action of a screen, in ink. `secondary`: every other action (move, add, log out).
 * `glass`: an action over the sky or on the glass navigation bar. `danger`: removes or disconnects.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'glass' | 'danger';

/**
 * The classes of a button's look, for a link that leads somewhere but should look like a button ("Get started").
 * It stays an `<a>`: a screen reader announces a link, and the browser lets it open in a new tab.
 */
export function buttonClass(variant: ButtonVariant = 'primary'): string {
  return `${styles.button} ${styles[variant]}`;
}

export type ButtonProps = Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & {
  variant?: ButtonVariant;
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
      class={[buttonClass(local.variant), local.class].filter(Boolean).join(' ')}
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
