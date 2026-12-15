// Layout for a list of things (workflows, runs): a wide column, the title with its one main action, and room for a search above the list.
import { Show, type JSX, type ParentProps } from 'solid-js';
import { Page } from '../../shared/ui/Page.tsx';
import styles from './ListLayout.module.css';

export type ListLayoutProps = ParentProps<{
  /** Already translated: the screen's h1 and browser tab title. */
  title: string;
  /** The screen's one main action, such as "New workflow": a primary `Button` or a link. */
  action?: JSX.Element;
  /** A search or filters, shown between the title and the list. */
  toolbar?: JSX.Element;
}>;

export function ListLayout(props: ListLayoutProps) {
  return (
    <Page title={props.title} width="wide" actions={props.action}>
      <Show when={props.toolbar}>
        <div class={styles.toolbar}>{props.toolbar}</div>
      </Show>
      {props.children}
    </Page>
  );
}
