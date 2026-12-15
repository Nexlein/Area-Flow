// Page the provider sends the user back to after its consent page: posts what it received once, then returns to the Services screen.
// The provider's address is WEB_URL/services/{service}/callback?state=…&code=… (or &error=… when the user declined).
import { useNavigate, useParams, useSearchParams } from '@solidjs/router';
import { onMount } from 'solid-js';
import { api, call } from '../../shared/api/client.ts';
import { toRequestError } from '../../shared/api/errors.ts';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { CenteredLayout } from '../layout/CenteredLayout.tsx';
import { connectionState } from './serviceConnection.ts';

/** A query value given once; given twice it is an array, which no provider sends. */
function single(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

export function ServiceCallback() {
  const { t } = useI18n();
  const params = useParams<{ service: string }>();
  const [query] = useSearchParams();
  const navigate = useNavigate();

  onMount(() => {
    const service = params.service;
    const state = single(query.state);
    const code = single(query.code);
    const error = single(query.error);
    // Replaces this page in the history: Back never lands here again with a used state
    const finish = (outcome: string | null) =>
      navigate('/services', {
        replace: true,
        state: connectionState({ service, code: outcome }),
      });

    // Without a state the server could only refuse it: the address did not come from our connection
    if (state === undefined) {
      finish('STATE_INVALID');
      return;
    }
    call(
      api.POST('/services/{service}/callback', {
        params: { path: { service } },
        body: { state, ...(code !== undefined && { code }), ...(error !== undefined && { error }) },
      }),
    ).then(
      () => finish(null),
      (failure: unknown) => {
        const failed = toRequestError(failure).code;
        // A query the server's rules refuse is as dead as an expired link: connecting again is the way out
        finish(failed === 'VALIDATION_FAILED' ? 'STATE_INVALID' : failed);
      },
    );
  });

  return (
    <CenteredLayout title={t('serviceCallback.title')}>
      <p role="status">{t('serviceCallback.working')}</p>
    </CenteredLayout>
  );
}
