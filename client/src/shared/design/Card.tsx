// Card of the design system: one item (a workflow, a block) on white, with its title over a hairline and free content below.
import { createUniqueId, type ParentProps } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import styles from './Card.module.css';

export type CardProps = ParentProps<{
  /** Already translated. */
  title: string;
  /** The title's level in the page's outline, so a card fits under any heading. */
  headingLevel?: 2 | 3 | 4;
}>;

export function Card(props: CardProps) {
  const titleId = createUniqueId();

  return (
    // An article: a self-contained item. Its heading does not name it by itself: aria-labelledby does,
    // so a screen reader's list of articles reads "Morning stand-up", not "article"
    <article class={styles.card} aria-labelledby={titleId}>
      <Dynamic component={`h${props.headingLevel ?? 3}`} id={titleId} class={styles.title}>
        {props.title}
      </Dynamic>
      <div class={styles.body}>{props.children}</div>
    </article>
  );
}
