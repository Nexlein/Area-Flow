// Service mark of a block: the Service's first letter in a tile, until a logo is bundled for it; the name always sits beside it.
import styles from './Builder.module.css';

export function ServiceLogo(props: { name: string }) {
  // Decoration: the Service's name is written next to it, so a screen reader would read the letter twice
  return (
    <span class={styles.logo} aria-hidden="true">
      {props.name.slice(0, 1).toUpperCase()}
    </span>
  );
}
