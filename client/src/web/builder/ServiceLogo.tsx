// Service mark of a block: the Service's first letter on a tile in its colour, until a logo is bundled for it; the name always sits beside it.
import styles from './Builder.module.css';

export function ServiceLogo(props: { id: string; name: string }) {
  // Decoration: the Service's name is written next to it, so a screen reader would read the letter twice
  // A Service without a colour of its own in the stylesheet keeps the theme's tile
  return (
    <span class={styles.logo} data-service={props.id} aria-hidden="true">
      {props.name.slice(0, 1).toUpperCase()}
    </span>
  );
}
