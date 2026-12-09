// Screen for an address no route matches, so a mistyped link ends on a page of the app rather than a blank one.
import { A } from '@solidjs/router';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Page } from '../../shared/ui/Page.tsx';

export function NotFound() {
  const { t } = useI18n();

  return (
    <Page title={t('notFound.title')}>
      <A href="/">{t('notFound.back')}</A>
    </Page>
  );
}
