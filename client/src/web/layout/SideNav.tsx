// Side navigation of the logged-in app: a labelled list of links, the current one marked in the markup, not only by colour.
import { A } from '@solidjs/router';
import { For } from 'solid-js';
import styles from './SideNav.module.css';

export type NavItem = {
  href: string;
  /** Already translated. */
  label: string;
  /** Current only on this exact address: for a link to `/`, which every address starts with. */
  end?: boolean;
};

export type SideNavProps = {
  /** Already translated: it names the landmark, so a screen reader can tell it from any other navigation. */
  label: string;
  items: readonly NavItem[];
};

export function SideNav(props: SideNavProps) {
  return (
    <nav aria-label={props.label} class={styles.nav}>
      <ul class={styles.list}>
        <For each={props.items}>
          {(item) => (
            <li>
              {/* The router sets aria-current="page" on the link whose address is open: the styles read it */}
              <A href={item.href} end={item.end} class={styles.link}>
                {item.label}
              </A>
            </li>
          )}
        </For>
      </ul>
    </nav>
  );
}
