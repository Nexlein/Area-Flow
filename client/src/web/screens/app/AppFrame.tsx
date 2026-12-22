// Frame of the logged-in screens: the site's bar, placed as on the front page, then the page's title and the page itself on paper, then the footer.
import { createEffect, Show, type JSX, type ParentProps } from 'solid-js';
import { SiteBar } from '../SiteBar.tsx';
import { SiteFooter } from '../SiteFooter.tsx';
import styles from './AppFrame.module.css';

export type AppFrameProps = ParentProps<{
  /** The page's heading and the start of its tab title. */
  title: string;
  /** One line under the heading. */
  lead?: string;
  /** The page's main action, beside its title ("New workflow"). */
  action?: JSX.Element;
}>;

export function AppFrame(props: AppFrameProps) {
  createEffect(() => {
    document.title = `${props.title} · Area-Flow`;
  });

  return (
    <div class={styles.page}>
      {/* The first screen: the bar and the page fill it, so the footer only shows once scrolled to */}
      <div class={styles.screen}>
        <header class={styles.top}>
          <SiteBar />
        </header>
        <main id="main" tabIndex={-1} class={styles.main}>
          <div class={styles.heading}>
            <div class={styles.titles}>
              <h1 class={styles.title}>{props.title}</h1>
              <Show when={props.lead}>
                <p class={styles.lead}>{props.lead}</p>
              </Show>
            </div>
            <Show when={props.action}>{props.action}</Show>
          </div>
          {props.children}
        </main>
      </div>
      <SiteFooter />
    </div>
  );
}
