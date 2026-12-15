// Screen frame of the clients: the main landmark, the screen's one h1 beside its main action, and the browser tab title (WCAG 2.4.2).
import { createEffect, Show, type JSX, type ParentProps } from 'solid-js';
import styles from './Page.module.css';

export type PageProps = ParentProps<{
  /** Already translated: it heads the screen and names the browser tab. */
  title: string;
  /** How wide the column may grow: `narrow` for a form, `default` for reading, `wide` for a list. */
  width?: 'narrow' | 'default' | 'wide';
  /** The screen's one main action (a button), shown on the title's row. */
  actions?: JSX.Element;
}>;

export function Page(props: PageProps) {
  createEffect(() => {
    document.title = `${props.title} – Area-Flow`;
  });

  return (
    // `id` and `tabIndex` let the app shell's skip link and route changes move focus here
    <main
      id="main"
      class={[
        styles.page,
        props.width === 'narrow' && styles.narrow,
        props.width === 'wide' && styles.wide,
      ]
        .filter(Boolean)
        .join(' ')}
      tabIndex={-1}
    >
      <div class={styles.header}>
        <h1 class={styles.title}>{props.title}</h1>
        <Show when={props.actions}>{props.actions}</Show>
      </div>
      {props.children}
    </main>
  );
}
