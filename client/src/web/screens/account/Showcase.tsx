// The slides of the account pages: one sky per slide, each showing a real pairing of two Services and what it does, in turn.
import { A } from '@solidjs/router';
import { createEffect, createSignal, For, onCleanup } from 'solid-js';
import { buttonClass } from '../../../shared/design/Button.tsx';
import type { PlainMessageKey } from '../../../shared/i18n/i18n.tsx';
import { useI18n } from '../../../shared/i18n/i18n.tsx';
import { ServiceChain } from '../ServiceChain.tsx';
import styles from './Showcase.module.css';

type Slide = {
  /** The sky it is drawn on: a different hour for each, so the change reads at a glance. */
  sky: 'dawn' | 'day' | 'dusk';
  /** The trigger's Service, then the REAction's. */
  from: { id: string; name: string };
  to: { id: string; name: string };
  text: PlainMessageKey;
};

const GITHUB = { id: 'github', name: 'GitHub' };
const DISCORD = { id: 'discord', name: 'Discord' };
const TIMER = { id: 'timer', name: 'Timer' };

/** Each one an Action and a REAction the server offers today: "New issue", "Every N minutes", "Send a message", "Comment on an issue". */
const SLIDES: readonly Slide[] = [
  { sky: 'day', from: GITHUB, to: DISCORD, text: 'showcase.issueToDiscord' },
  { sky: 'dawn', from: TIMER, to: DISCORD, text: 'showcase.timerToDiscord' },
  { sky: 'dusk', from: GITHUB, to: GITHUB, text: 'showcase.thankAuthor' },
];

/** Long enough to read a sentence twice. */
const TURN_MS = 6000;

export function Showcase() {
  const { t } = useI18n();
  const [current, setCurrent] = createSignal(0);
  // Turning waits while keyboard focus is on the slides, and stops for good once someone picks one: the way to pause
  // it that WCAG 2.2.2 asks for. A pointer resting there does not hold it, so the slides keep turning for a reader.
  // Under "reduce motion" they still turn, without the fade or the drop (base.css stills them)
  const [held, setHeld] = createSignal(false);
  const [picked, setPicked] = createSignal(false);

  createEffect(() => {
    if (held() || picked()) return;
    const timer = setInterval(() => setCurrent((index) => (index + 1) % SLIDES.length), TURN_MS);
    onCleanup(() => clearInterval(timer));
  });

  return (
    <aside
      class={styles.showcase}
      aria-label={t('showcase.label')}
      onFocusIn={() => setHeld(true)}
      onFocusOut={() => setHeld(false)}
    >
      {/* Read aloud only when someone picked the slide: a slide turning by itself would interrupt them */}
      <div class={styles.slides} aria-live={picked() ? 'polite' : 'off'}>
        <For each={SLIDES}>
          {(slide, index) => (
            <div
              class={styles.slide}
              data-sky={slide.sky}
              data-current={index() === current() ? '' : undefined}
              aria-hidden={index() === current() ? undefined : 'true'}
            >
              {/* The two Services joined by a track, as on the front page: decoration, the sentence says it */}
              <div class={styles.pair}>
                <ServiceChain services={[slide.from, slide.to]} size="large" on="sky" />
              </div>
              <p class={styles.caption}>{t(slide.text)}</p>
            </div>
          )}
        </For>
      </div>
      {/* Over the sky, so in glass; the brand above the form leads to the same page */}
      <A href="/" class={`${buttonClass('glass')} ${styles.back}`}>
        {t('account.backToSite')}
        <svg class={styles.arrow} viewBox="0 0 20 20" aria-hidden="true">
          <path d="M4 10h12M11 5l5 5-5 5" />
        </svg>
      </A>
      <div class={styles.dots}>
        <For each={SLIDES}>
          {(_, index) => (
            <button
              type="button"
              class={styles.dot}
              aria-label={t('showcase.pick', { number: index() + 1, count: SLIDES.length })}
              aria-current={index() === current() ? 'true' : undefined}
              onClick={() => {
                setCurrent(index());
                setPicked(true);
              }}
            >
              <span class={styles.bar} />
            </button>
          )}
        </For>
      </div>
    </aside>
  );
}
