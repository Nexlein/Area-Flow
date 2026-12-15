// Layout for a short form (login, account): one narrow column in a card, centred when the window has room and at the top when it has not.
import type { ParentProps } from 'solid-js';
import { Page } from '../../shared/ui/Page.tsx';
import styles from './CenteredLayout.module.css';

export type CenteredLayoutProps = ParentProps<{
  /** Already translated: the screen's h1 and browser tab title. */
  title: string;
}>;

export function CenteredLayout(props: CenteredLayoutProps) {
  return (
    <div class={styles.centered}>
      <div class={styles.card}>
        <Page title={props.title} width="narrow">
          {props.children}
        </Page>
      </div>
    </div>
  );
}
