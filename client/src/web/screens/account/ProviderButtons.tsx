// Sign-in with another account (Google, GitHub), under the account forms: drawn now, switched off until the server offers OIDC.
import { createUniqueId, For } from 'solid-js';
import { Button } from '../../../shared/design/Button.tsx';
import { useI18n } from '../../../shared/i18n/i18n.tsx';
import { SERVICE_MARKS } from '../serviceMarks.ts';
import styles from './ProviderButtons.module.css';

/**
 * Google's "G" is a trademark of Google LLC, shown only to name the sign-in it stands for. The path is Simple Icons'
 * drawing (simpleicons.org, CC0), copied unchanged; it is one colour, and Google asks for its four-colour mark once the
 * button works. GitHub's mark is the one its Service's ball wears.
 */
const GOOGLE =
  'M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z';

/** Brand names, not translated. */
const PROVIDERS = [
  { name: 'Google', mark: GOOGLE },
  { name: 'GitHub', mark: SERVICE_MARKS['github']!.d },
];

export function ProviderButtons() {
  const { t } = useI18n();
  const soonId = createUniqueId();

  return (
    <div class={styles.providers}>
      {/* A rule each side of the words, drawn by CSS: the line itself means nothing to a screen reader */}
      <p class={styles.divider}>{t('account.or')}</p>
      <div class={styles.row}>
        <For each={PROVIDERS}>
          {(provider) => (
            // Disabled, and saying why: a button that looks ready but does nothing would be a trap
            <Button variant="secondary" disabled aria-describedby={soonId}>
              <svg class={styles.mark} viewBox="0 0 24 24" aria-hidden="true">
                <path d={provider.mark} />
              </svg>
              {provider.name}
            </Button>
          )}
        </For>
      </div>
      {/* Off the screen, the switched-off look says it; kept for screen readers, which read it with each button */}
      <p id={soonId} class="visually-hidden">
        {t('account.providersSoon')}
      </p>
    </div>
  );
}
