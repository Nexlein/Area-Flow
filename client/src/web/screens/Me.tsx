// Example screen to copy: a protected page that loads data from the server and shows the shared loading and error states.
// Copy it, replace the call and the texts, and register the route in routes.tsx ("Client: add a screen" in HOWTOCONTRIBUTE.md).
import { api, call } from '../../shared/api/client.ts';
import { Resource } from '../../shared/api/Resource.tsx';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Page } from '../../shared/ui/Page.tsx';

export function Me() {
  const { t } = useI18n();

  return (
    <Page title={t('me.title')}>
      {/* `call` makes the typed request throw on failure; `Resource` shows the wait, the error and the retry */}
      <Resource load={() => call(api.GET('/me'))}>
        {(me) => <p>{t('me.userId', { userId: me.userId })}</p>}
      </Resource>
    </Page>
  );
}
