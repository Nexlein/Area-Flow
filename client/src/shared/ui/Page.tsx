// Screen frame of the clients: the main landmark, the screen's one h1, and the browser tab title (WCAG 2.4.2).
import { createEffect, type ParentProps } from 'solid-js';
import styles from './Page.module.css';

export type PageProps = ParentProps<{
  /** Already translated: it heads the screen and names the browser tab. */
  title: string;
}>;

export function Page(props: PageProps) {
  createEffect(() => {
    document.title = `${props.title} – Area-Flow`;
  });

  return (
    // `id` and `tabIndex` let the app shell's skip link and route changes move focus here
    <main id="main" class={styles.page} tabIndex={-1}>
      <h1 class={styles.title}>{props.title}</h1>
      {props.children}
    </main>
  );
}
