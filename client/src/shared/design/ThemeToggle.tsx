// Theme button of the design system: a round glass button whose sun sets into a moon, pressed while the dark theme is on.
import { createUniqueId, For } from 'solid-js';
import { useI18n } from '../i18n/i18n.tsx';
import { useTheme } from './theme.tsx';
import styles from './ThemeToggle.module.css';

// The sun's eight rays, every 45°, from 8 to 10.5 units off its centre
const RAYS = Array.from({ length: 8 }, (_, index) => (index * Math.PI) / 4);

export function ThemeToggle() {
  const { t } = useI18n();
  const { theme, toggle } = useTheme();
  // One page can show two of them (the bar and the design system's sidebar): each needs its own mask
  const bite = `theme-bite-${createUniqueId()}`;

  return (
    // A toggle button: one name, "Dark theme", and pressed or not, rather than a label that flips and leaves the
    // reader wondering whether it names the state or the action (WAI-ARIA button pattern)
    <button
      type="button"
      class={styles.toggle}
      aria-label={t('ui.theme.dark')}
      aria-pressed={theme() === 'dark'}
      data-theme={theme()}
      onClick={toggle}
    >
      <svg class={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
        {/* The moon is the sun with a bite out of it: a dark disc that slides over its edge as it grows */}
        <mask id={bite}>
          <rect width="24" height="24" fill="white" />
          <circle class={styles.bite} cx="24" cy="10" r="6" fill="black" />
        </mask>
        <circle class={styles.body} cx="12" cy="12" r="5" mask={`url(#${bite})`} />
        <g class={styles.rays}>
          <For each={RAYS}>
            {(angle) => (
              <line
                x1={12 + 8 * Math.cos(angle)}
                y1={12 + 8 * Math.sin(angle)}
                x2={12 + 10.5 * Math.cos(angle)}
                y2={12 + 10.5 * Math.sin(angle)}
              />
            )}
          </For>
        </g>
      </svg>
    </button>
  );
}
