// The Services a workflow links, as Service logos joined by a track: on the account slides and on each workflow card.
import { For, Show } from 'solid-js';
import styles from './ServiceChain.module.css';
import { ServiceLogo } from './ServiceLogo.tsx';

export type ChainService = { id: string; name: string };

export type ServiceChainProps = {
  /** In order: the trigger's Service, then each REAction's. */
  services: readonly ChainService[];
  /** `large` on the slides, `small` on a card. */
  size: 'large' | 'small';
  /** What the track is drawn on: glass over a sky, or a line on paper. */
  on: 'sky' | 'paper';
  /** Services left out: drawn as a last "+N" ball, so a long workflow keeps the row's length. */
  more?: number;
};

export function ServiceChain(props: ServiceChainProps) {
  return (
    // Decoration: the sentence beside it says what it does
    <div class={styles.chain} data-size={props.size} data-on={props.on} aria-hidden="true">
      <For each={props.services}>
        {(service, index) => (
          <>
            <Show when={index() > 0}>
              <span class={styles.track} />
            </Show>
            <ServiceLogo service={service} size={props.size === 'large' ? 'large' : 'medium'} />
          </>
        )}
      </For>
      <Show when={(props.more ?? 0) > 0}>
        <span class={styles.track} />
        <span class={styles.more} data-more="">
          +{props.more}
        </span>
      </Show>
    </div>
  );
}
