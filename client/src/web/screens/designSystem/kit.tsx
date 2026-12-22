// Building blocks of the design-system parts: a part's page (its h1, lead and tab title) and a specimen (a titled preview with its code).
import { createEffect, createUniqueId, Show, type ParentProps } from 'solid-js';
import styles from './designSystem.module.css';

export type DsPageProps = ParentProps<{
  /** Already translated: heads the part and names the browser tab. */
  title: string;
  lead: string;
}>;

export function DsPage(props: DsPageProps) {
  createEffect(() => {
    document.title = `${props.title} – Area-Flow`;
  });

  return (
    <div class={styles.page}>
      <header class={styles.intro}>
        <h1 class={styles.title}>{props.title}</h1>
        <p class={styles.lead}>{props.lead}</p>
      </header>
      {props.children}
    </div>
  );
}

export type SpecimenProps = ParentProps<{
  /** Already translated. */
  title: string;
  /** How to write what the preview shows. Code, so never translated. */
  code?: string;
  /** `canvas` (default): on a dotted well, for components. `plain`: straight on the page, for swatches and scales. */
  frame?: 'canvas' | 'plain';
}>;

export function Specimen(props: SpecimenProps) {
  const id = createUniqueId();

  return (
    <section class={styles.specimen} aria-labelledby={id}>
      <h2 id={id} class={styles.specimenTitle}>
        {props.title}
      </h2>
      <div class={props.frame === 'plain' ? styles.plain : styles.canvas}>{props.children}</div>
      <Show when={props.code}>
        {(code) => (
          <pre class={styles.code}>
            <code>{code()}</code>
          </pre>
        )}
      </Show>
    </section>
  );
}
