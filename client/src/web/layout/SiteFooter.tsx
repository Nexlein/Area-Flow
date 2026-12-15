// Content-info landmark of the web client: one quiet line at the foot of every screen, saying what the project is.
import { useI18n } from '../../shared/i18n/i18n.tsx';
import styles from './SiteFooter.module.css';

export function SiteFooter() {
  const { t } = useI18n();

  return (
    <footer class={styles.footer}>
      <p class={styles.text}>{t('app.footer')}</p>
    </footer>
  );
}
