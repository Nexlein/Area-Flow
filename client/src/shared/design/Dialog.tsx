// Modal dialog of the design system: the native <dialog>, open while its owner says so, over a dimmed and inert page.
// The browser keeps focus inside it and gives it back to what opened it; Escape asks the owner to close it.
// A click outside does nothing: a text selection ending there would close it by mistake, and Escape or Close are always there.
import { createEffect, onCleanup, type ParentProps } from 'solid-js';
import styles from './Dialog.module.css';

export type DialogProps = ParentProps<{
  open: boolean;
  /** Asked to close it (Escape): it closes once `open` follows. */
  onClose: () => void;
  /** The id of its heading, which names it. */
  labelledBy: string;
  class?: string;
}>;

export function Dialog(props: DialogProps) {
  let dialog!: HTMLDialogElement;

  createEffect(() => {
    if (props.open && !dialog.open) dialog.showModal();
    if (!props.open && dialog.open) dialog.close();
  });
  // A dialog removed while open (its page left) would keep the page inert
  onCleanup(() => {
    if (dialog.open) dialog.close();
  });

  return (
    <dialog
      ref={dialog}
      class={`${styles.dialog} ${props.class ?? ''}`}
      aria-labelledby={props.labelledBy}
      onCancel={(event) => {
        // Escape: the owner decides, so Escape, Back and Close all take the same way out
        event.preventDefault();
        props.onClose();
      }}
    >
      <div class={styles.content}>{props.children}</div>
    </dialog>
  );
}
