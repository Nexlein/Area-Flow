// Layout for the logged-in app: side navigation next to the content when there is room, wrapped above it when there is not.
import type { JSX, ParentProps } from 'solid-js';
import { Page } from '../../shared/ui/Page.tsx';
import { SideNav, type NavItem } from './SideNav.tsx';
import styles from './SidebarLayout.module.css';

export type SidebarLayoutProps = ParentProps<{
  /** Already translated: the screen's h1 and browser tab title. */
  title: string;
  /** Already translated: names the navigation landmark. */
  navLabel: string;
  items: readonly NavItem[];
  /** The screen's one main action, shown on the title's row. */
  action?: JSX.Element;
}>;

export function SidebarLayout(props: SidebarLayoutProps) {
  return (
    // The container is this element, not the window: the layout follows the width it is given, in a preview as in the app
    <div class={styles.layout}>
      <div class={styles.grid}>
        {/* Before the content in the markup, so the keyboard reaches it first; the skip link jumps over it */}
        <SideNav label={props.navLabel} items={props.items} />
        <Page title={props.title} width="wide" actions={props.action}>
          {props.children}
        </Page>
      </div>
    </div>
  );
}
