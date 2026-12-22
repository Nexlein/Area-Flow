// The face of a Service's ball, as SVG centred on 0,0: a disc in the Service's colour with its logo in white, or its first letter.
import { Show } from 'solid-js';
import styles from './ServiceBall.module.css';
import { SERVICE_MARKS } from './serviceMarks.ts';

/** Radius of the disc, in the units of the SVG that draws it. */
export const BALL_RADIUS = 30;
/** Width of a mark on the disc, leaving a margin of colour around it. */
const MARK = 34;

export function ServiceBallFace(props: { service: { id: string; name: string } }) {
  return (
    <g class={styles.face} data-service={props.service.id}>
      <circle r={BALL_RADIUS} class={styles.disc} />
      <Show
        when={SERVICE_MARKS[props.service.id]}
        fallback={
          <text class={styles.letter} text-anchor="middle" dominant-baseline="central">
            {props.service.name.slice(0, 1).toUpperCase()}
          </text>
        }
      >
        {(mark) => (
          // From the mark's 24×24 grid to MARK units, centred on the disc
          <path
            d={mark().d}
            class={styles.mark}
            data-paint={mark().paint}
            transform={`translate(${-MARK / 2} ${-MARK / 2}) scale(${MARK / 24})`}
          />
        )}
      </Show>
    </g>
  );
}
