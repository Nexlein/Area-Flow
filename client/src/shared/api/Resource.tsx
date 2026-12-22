// Data a screen loads from the server: the same wait, the same translated error with a retry, and the data once it is there, on every screen.
// Data that loads but cannot be drawn shows the same error, so a screen never waits forever.
import { createResource, ErrorBoundary, Match, Switch, type JSX } from 'solid-js';
import { Alert } from '../design/Alert.tsx';
import { Button } from '../design/Button.tsx';
import { useI18n, type MessageKey } from '../i18n/i18n.tsx';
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

  const failure = (text: string, retry: () => void) => (
    <Alert title={t('error.title')}>
      <p>{text}</p>
      <Button variant="secondary" onClick={retry}>
        {t('resource.retry')}
      </Button>
    </Alert>
  );

  return (
    <Switch>
      <Match when={data.error !== undefined}>{failure(errorText(), () => void refetch())}</Match>
      <Match when={data.loading}>
        <p role="status">{t('resource.loading')}</p>
      </Match>
      <Match when={data.state === 'ready'}>
        {/* Data the screen cannot draw (a server older than the client, a bug) fails like a load, never as an endless wait */}
        <ErrorBoundary
          fallback={(error: unknown, reset) => {
            console.error(error);
            return failure(t('error.UNKNOWN'), () => {
              reset();
              void refetch();
            });
          }}
        >
          {props.children(data.latest as Data)}
        </ErrorBoundary>
      </Match>
    </Switch>
  );
}
