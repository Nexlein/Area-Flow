// Navigation bar of the v2 design system: a floating glass pill with the brand as a way home, the main links, and actions at its end.
import { A } from '@solidjs/router';
import { For, Show, type JSX } from 'solid-js';
import styles from './NavBar.module.css';

export type NavLink = {
  href: string;
  /** Already translated. */
  label: string;
};

export type NavBarProps = {
  /** Already translated: names the navigation landmark for screen readers ("Main"). */
  label: string;
  /** The product's name or mark: a link to the home screen. */
  brand: JSX.Element;
  /** The main screens; none on the logged-out front page. */
  links?: readonly NavLink[];
  /** At the bar's end: log in, sign up, the account menu. */
  actions?: JSX.Element;
};

export function NavBar(props: NavBarProps) {
  return (
    <nav class={styles.bar} aria-label={props.label}>
      <A href="/" class={styles.brand} end>
        {props.brand}
      </A>
      <Show when={props.links?.length}>
        <ul class={styles.links}>
          <For each={props.links}>
            {(link) => (
              <li>
                {/* `end`: /workflows is not the current page when /workflows/42 is open. The router marks the current one with aria-current */}
                <A href={link.href} class={styles.link} activeClass={styles.current} end>
                  {link.label}
                </A>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show when={props.actions}>
        <div class={styles.actions}>{props.actions}</div>
      </Show>
    </nav>
  );
}
