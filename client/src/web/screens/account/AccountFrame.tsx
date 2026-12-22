// Frame of the account pages (log in, and register next): one card, its form on the left and the sky slides inset on the right.
import { A } from '@solidjs/router';
import { createEffect, type JSX, type ParentProps } from 'solid-js';
import styles from './AccountFrame.module.css';
import { Showcase } from './Showcase.tsx';

export type AccountFrameProps = ParentProps<{
  /** The page's heading and the start of its tab title. */
  title: string;
  /** One line under the heading, usually the way to the other account page. */
  lead: JSX.Element;
  /**
   * Set when the page turns into its result ("Check your inbox"): the heading takes focus, so the button that was
   * pressed, now gone, does not drop focus to the page, and a screen reader reads the result (WCAG 2.4.3).
   */
  focusHeading?: boolean;
}>;

export function AccountFrame(props: AccountFrameProps) {
  let heading: HTMLHeadingElement | undefined;
  createEffect(() => {
    document.title = `${props.title} · Area-Flow`;
  });
  createEffect(() => {
    if (props.focusHeading) heading?.focus();
  });

  return (
    <div class={styles.page}>
      <div class={styles.frame}>
        <div class={styles.column}>
          <header>
            {/* The way back to the front page: the brand, as on every page */}
            <A href="/" class={styles.brand}>
              Area-Flow
            </A>
          </header>
          <main id="main" tabIndex={-1} class={styles.content}>
            <h1 ref={heading} tabIndex={-1} class={styles.title}>
              {props.title}
            </h1>
            <p class={styles.lead}>{props.lead}</p>
            {props.children}
          </main>
        </div>
        <Showcase />
      </div>
    </div>
  );
}
