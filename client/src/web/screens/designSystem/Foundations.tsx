// Foundations parts of the design-system site: the tokens themselves (colour, type, shape, elevation, space), each drawn as it is.
import { For } from 'solid-js';
import { useI18n } from '../../../shared/i18n/i18n.tsx';
import styles from './designSystem.module.css';
import { DsPage, Specimen } from './kit.tsx';

/** Token names are shown as they are written in code, so they are never translated. */
const NEUTRALS = [
  'bg',
  'surface',
  'surface-sunken',
  'border',
  'border-strong',
  'text-muted',
  'text',
];
const FEEDBACK = ['ink', 'focus', 'link', 'danger', 'success', 'warning', 'info'];
const SERVICES = ['brand-timer', 'brand-github', 'brand-discord'];
const TYPE_SCALE = ['2xl', 'xl', 'lg', 'base', 'sm', 'xs'] as const;
const RADII = ['sm', 'md', 'lg', 'xl', 'pill'] as const;
const SHADOWS = ['sm', 'md', 'lg'] as const;
const SPACES = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16] as const;

function Swatches(props: { names: readonly string[] }) {
  return (
    <ul class={styles.grid}>
      <For each={props.names}>
        {(name) => (
          <li class={styles.item}>
            <span class={styles.chip} style={{ background: `var(--color-${name})` }} />
            <code class={styles.label}>--color-{name}</code>
          </li>
        )}
      </For>
    </ul>
  );
}

export function Colours() {
  const { t } = useI18n();
  return (
    <DsPage title={t('ds.colours.title')} lead={t('ds.colours.lead')}>
      <Specimen title={t('ds.colours.neutrals')} frame="plain">
        <Swatches names={NEUTRALS} />
      </Specimen>
      <Specimen title={t('ds.colours.feedback')} frame="plain">
        <Swatches names={FEEDBACK} />
      </Specimen>
      <Specimen title={t('ds.colours.services')} frame="plain">
        <Swatches names={SERVICES} />
      </Specimen>
    </DsPage>
  );
}

export function Typography() {
  const { t } = useI18n();
  return (
    <DsPage title={t('ds.typography.title')} lead={t('ds.typography.lead')}>
      <Specimen title={t('ds.typography.families')} frame="plain">
        <ul class={styles.scale}>
          <li class={styles.scaleRow}>
            <code class={styles.label}>--font-display</code>
            <span class={styles.display}>{t('ds.typography.sample')}</span>
          </li>
          <li class={styles.scaleRow}>
            <code class={styles.label}>--font-sans</code>
            <span style={{ 'font-size': 'var(--text-2xl)' }}>{t('ds.typography.sample')}</span>
          </li>
        </ul>
      </Specimen>
      <Specimen title={t('ds.typography.scale')} frame="plain">
        <ul class={styles.scale}>
          <For each={TYPE_SCALE}>
            {(step) => (
              <li class={styles.scaleRow}>
                <code class={styles.label}>--text-{step}</code>
                <span style={{ 'font-size': `var(--text-${step})` }}>
                  {t('ds.typography.sample')}
                </span>
              </li>
            )}
          </For>
        </ul>
      </Specimen>
    </DsPage>
  );
}

export function Shape() {
  const { t } = useI18n();
  return (
    <DsPage title={t('ds.shape.title')} lead={t('ds.shape.lead')}>
      <Specimen title={t('ds.shape.radius')} code={'border-radius: var(--radius-lg);'}>
        <ul class={styles.grid}>
          <For each={RADII}>
            {(radius) => (
              <li class={styles.item}>
                <span class={styles.box} style={{ 'border-radius': `var(--radius-${radius})` }} />
                <code class={styles.label}>--radius-{radius}</code>
              </li>
            )}
          </For>
        </ul>
      </Specimen>
    </DsPage>
  );
}

export function Elevation() {
  const { t } = useI18n();
  return (
    <DsPage title={t('ds.elevation.title')} lead={t('ds.elevation.lead')}>
      <Specimen title={t('ds.elevation.shadows')} code={'box-shadow: var(--shadow-md);'}>
        <ul class={styles.grid}>
          <For each={SHADOWS}>
            {(shadow) => (
              <li class={styles.item}>
                <span
                  class={styles.box}
                  style={{
                    'border-radius': 'var(--radius-lg)',
                    'box-shadow': `var(--shadow-${shadow})`,
                  }}
                />
                <code class={styles.label}>--shadow-{shadow}</code>
              </li>
            )}
          </For>
        </ul>
      </Specimen>
    </DsPage>
  );
}

export function Spacing() {
  const { t } = useI18n();
  return (
    <DsPage title={t('ds.spacing.title')} lead={t('ds.spacing.lead')}>
      <Specimen title={t('ds.spacing.scale')} frame="plain">
        <ul class={styles.scale}>
          <For each={SPACES}>
            {(step) => (
              <li class={styles.scaleRow}>
                <code class={styles.label}>--space-{step}</code>
                <span class={styles.bar} style={{ width: `var(--space-${step})` }} />
              </li>
            )}
          </For>
        </ul>
      </Specimen>
    </DsPage>
  );
}
