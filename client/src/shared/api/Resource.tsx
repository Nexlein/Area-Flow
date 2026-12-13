// Data a screen loads from the server: the same wait, the same translated error with a retry, and the data once it is there, on every screen.
import { createResource, Match, Switch, type JSX } from 'solid-js';
import { useI18n, type MessageKey } from '../i18n/i18n.tsx';
import { Alert } from '../ui/Alert.tsx';
import { Button } from '../ui/Button.tsx';
import { isKnownCode, toRequestError } from './errors.ts';

export type ResourceProps<Data> = {
  /** Calls the server, through `call` of `client.ts`; called again on each retry. */
  load: () => Promise<Data>;
  /** Rendered with the data once loaded: it never runs while loading or after a failure. */
  children: (data: Data) => JSX.Element;
};

export function Resource<Data>(props: ResourceProps<Data>) {
  const { t } = useI18n();
  const [data, { refetch }] = createResource(() =>
    props.load().catch((e: unknown) => Promise.reject(toRequestError(e))),
  );

  // An error code the client has no text for still gets a sentence, never a raw code
  const errorText = (): string => {
    const code = toRequestError(data.error).code;
    return t(isKnownCode(code) ? (`error.${code}` satisfies MessageKey) : 'error.UNKNOWN');
  };

  return (
    <Switch>
      <Match when={data.error !== undefined}>
        <Alert tone="error" title={t('error.title')}>
          <p>{errorText()}</p>
          <Button variant="secondary" onClick={() => void refetch()}>
            {t('resource.retry')}
          </Button>
        </Alert>
      </Match>
      <Match when={data.loading}>
        <p role="status">{t('resource.loading')}</p>
      </Match>
      <Match when={data.state === 'ready'}>{props.children(data.latest as Data)}</Match>
    </Switch>
  );
}
