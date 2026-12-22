// Background of the front page: the Services the server offers, as balls that fall in from the top and roll down two curved tracks, without end.
import { createMemo, createResource, For, Show } from 'solid-js';
import { api } from '../../shared/api/client.ts';
import { prefersReducedMotion } from '../../shared/design/motion.ts';
import type { CatalogueService } from '../builder/catalogue.ts';
import { BALL_RADIUS, ServiceBallFace } from './ServiceBall.tsx';
import styles from './ServiceTracks.module.css';

/**
 * The drawing's own units: the layer covers the sky whatever its size (`slice`), cropping the sides on narrow screens.
 * Each track starts above the sky, so a ball falls in, and leaves it at a side, so it rolls out; both keep to the outer thirds, away from the title.
 */
const WIDTH = 1440;
const HEIGHT = 900;
const TRACKS = [
  'M 250 -80 C 260 140 390 300 340 470 C 300 610 160 700 -80 760',
  'M 1190 -80 C 1180 160 1050 320 1100 500 C 1150 660 1300 740 1520 760',
];
/** Seconds for a ball to run a whole track. */
const LAP = 20;
/** Seconds between two balls entering the same track. LAP is a whole number of beats, so the rhythm never stutters when the loop restarts. */
const BEAT = 4;
const SLOTS = LAP / BEAT;
/** One turn per circumference travelled, so a ball rolls instead of sliding; the tracks are about 950 units long. */
const TURN = (LAP * 2 * Math.PI * BALL_RADIUS) / 950;

/** The Services of about.json. The animation is decoration: if the catalogue cannot be read, the sky stays empty. */
async function loadServices(): Promise<CatalogueService[]> {
  try {
    const { data } = await api.GET('/about.json');
    return data?.services ?? [];
  } catch {
    return [];
  }
}

type Ball = {
  service: CatalogueService;
  /** The track's path, which the ball follows exactly. */
  path: string;
  /** Seconds into its lap at the start: the page opens with the tracks already busy, not empty. */
  phase: number;
};

/**
 * One ball per beat on each track, the Services taking turns. The second track runs half a beat later, so a ball
 * enters the sky every BEAT / 2 seconds, on one side or the other.
 */
function schedule(services: readonly CatalogueService[]): Ball[] {
  if (services.length === 0) return [];
  return TRACKS.flatMap((path, track) =>
    Array.from({ length: SLOTS }, (_, slot) => ({
      // Shifted by one on the second track, so each track shows every Service, whatever their number
      service: services[(slot + track) % services.length]!,
      path,
      phase: slot * BEAT + (track * BEAT) / 2,
    })),
  );
}

export function ServiceTracks() {
  const [services] = createResource(loadServices);
  const balls = createMemo(() => schedule(services() ?? []));
  // Under "reduce motion", the balls stay where they are
  const still = prefersReducedMotion();

  return (
    // aria-hidden: pure decoration; the Services are named where people choose them, not in a moving picture
    <svg
      class={styles.layer}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <For each={TRACKS}>{(d) => <path d={d} class={styles.track} />}</For>
      <For each={balls()}>
        {(ball) => (
          <g class={styles.ball}>
            <Show
              when={!still}
              fallback={
                // Still: the same point of the track for the whole (frozen) animation, so the ball rests there
                <animateMotion
                  path={ball.path}
                  dur="1s"
                  fill="freeze"
                  calcMode="linear"
                  keyPoints={`${ball.phase / LAP};${ball.phase / LAP}`}
                  keyTimes="0;1"
                />
              }
            >
              {/* A negative start: the ball is already that far along when the page opens. Then it loops forever */}
              <animateMotion
                path={ball.path}
                dur={`${LAP}s`}
                begin={`-${ball.phase}s`}
                repeatCount="indefinite"
              />
            </Show>
            <g>
              <Show when={!still}>
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  from="0"
                  to="360"
                  dur={`${TURN}s`}
                  repeatCount="indefinite"
                />
              </Show>
              <ServiceBallFace service={ball.service} />
            </g>
          </g>
        )}
      </For>
    </svg>
  );
}
