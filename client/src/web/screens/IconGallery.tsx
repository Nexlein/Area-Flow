// Icon gallery of the web client: every icon of the shared list with its name, plus the two ways to use one in a button.
import { For } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Icon } from '../../shared/ui/Icon.tsx';
import { iconNames } from '../../shared/ui/icons.ts';
import { LanguageSwitcher } from '../../shared/ui/LanguageSwitcher.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import styles from './IconGallery.module.css';

export function IconGallery() {
  const { t } = useI18n();

  return (
    <Page title={t('icons.title')}>
      <p class={styles.intro}>{t('icons.intro')}</p>
      <LanguageSwitcher />

      <section class={styles.section} aria-labelledby="icons-all">
        <h2 id="icons-all" class={styles.heading}>
          {t('icons.all.title')}
        </h2>
        {/* Built from the list itself: an icon added there appears here, so none can be missing */}
        <ul class={styles.grid}>
          <For each={iconNames}>
            {(name) => (
              <li class={styles.item}>
                <Icon name={name} />
                <code>{name}</code>
              </li>
            )}
          </For>
        </ul>
      </section>

      <section class={styles.section} aria-labelledby="icons-use">
        <h2 id="icons-use" class={styles.heading}>
          {t('icons.use.title')}
        </h2>
        <div class={styles.row}>
          {/* Next to a text the icon is decoration: the text names the button */}
          <Button variant="danger">
            <Icon name="trash" />
            {t('icons.use.withText')}
          </Button>
          {/* Alone, the icon is the only content: its label names the button */}
          <Button variant="secondary">
            <Icon name="trash" label={t('icons.use.iconOnly')} />
          </Button>
        </div>
      </section>
    </Page>
  );
}
