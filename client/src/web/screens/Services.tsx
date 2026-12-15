// Services screen: the catalogue of about.json, each Service's Actions and REActions, and connecting or disconnecting the user's account on it.
// Connecting leaves for the provider's consent page; the provider sends the user back to ServiceCallback.tsx, which returns here.
import { useLocation, useNavigate } from '@solidjs/router';
import { createSignal, For, onCleanup, onMount, Show, untrack } from 'solid-js';
import { api, call } from '../../shared/api/client.ts';
import { isKnownCode, toRequestError } from '../../shared/api/errors.ts';
import { Resource } from '../../shared/api/Resource.tsx';
import type { paths } from '../../shared/api/schema.d.ts';
import { useI18n, type MessageKey, type Translate } from '../../shared/i18n/i18n.tsx';
import { leaveTo } from '../../shared/navigation.ts';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { ListLayout } from '../layout/ListLayout.tsx';
import { Outcome } from './accountParts.tsx';
import { readConnection, type Connection } from './serviceConnection.ts';
import styles from './Services.module.css';

type Catalogue = paths['/about.json']['get']['responses'][200]['content']['application/json'];
type Service = Catalogue['services'][number];
type ServiceNode = Service['actions'][number];
type Subscription =
  paths['/subscriptions']['get']['responses'][200]['content']['application/json'][number];

/** Codes of a connection's outcome with a sentence of their own; any other is worded by its `error.*` text. */
const OUTCOME_TEXTS: Readonly<
  Record<string, 'services.ACCESS_DENIED' | 'services.STATE_INVALID' | 'services.CONNECTION_FAILED'>
> = {
  ACCESS_DENIED: 'services.ACCESS_DENIED',
  STATE_INVALID: 'services.STATE_INVALID',
  CONNECTION_FAILED: 'services.CONNECTION_FAILED',
};

/** A failed call worded for the user: never the server's `message`, which is for developers. */
function errorText(t: Translate, code: string): string {
  return t(isKnownCode(code) ? (`error.${code}` satisfies MessageKey) : 'error.UNKNOWN');
}

export function Services() {
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  // Only the callback screen sets it, through the router: an address someone sends cannot show a fake outcome
  const connection = readConnection(location.state);
  // Shown once: a reload or a return to this entry later does not repeat it
  onMount(() => {
    if (connection) navigate(location.pathname, { replace: true, scroll: false, state: undefined });
  });

  return (
    <ListLayout title={t('services.title')}>
      <p class={styles.intro}>{t('services.intro')}</p>
      <Resource
        load={() => Promise.all([call(api.GET('/about.json')), call(api.GET('/subscriptions'))])}
      >
        {([catalogue, subscriptions]) => (
          <ServiceList
            catalogue={catalogue}
            subscriptions={subscriptions}
            connection={connection}
          />
        )}
      </Resource>
    </ListLayout>
  );
}

function ServiceList(props: {
  catalogue: Catalogue;
  subscriptions: readonly Subscription[];
  connection: Connection | null;
}) {
  // Loaded once; a disconnection then updates it here, as the server answered no body to reload
  const [connected, setConnected] = createSignal(
    untrack(() => new Map(props.subscriptions.map((sub) => [sub.service, sub]))),
  );
  // Only for a Service of the catalogue: the callback's address names the Service, and its text is never shown
  const outcomeService = () =>
    props.catalogue.services.find((service) => service.id === props.connection?.service);
  const forget = (id: string) =>
    setConnected((current) => {
      const next = new Map(current);
      next.delete(id);
      return next;
    });

  return (
    <>
      <Show when={outcomeService()}>
        {(service) => (
          <ConnectionOutcome service={service()} code={props.connection?.code ?? null} />
        )}
      </Show>
      <ul class={styles.list}>
        <For each={props.catalogue.services}>
          {(service) => (
            <li>
              <ServiceCard
                service={service}
                subscription={connected().get(service.id)}
                onDisconnected={() => forget(service.id)}
              />
            </li>
          )}
        </For>
      </ul>
    </>
  );
}

/**
 * What became of the connection the user started, once the provider sent them back. It takes focus, unlike a result
 * shown on arrival (`Outcome` in accountParts.tsx): this one answers the user's own press on Connect, made before the
 * provider's page, so it is read first rather than the screen around it (WCAG 2.4.3).
 */
function ConnectionOutcome(props: { service: Service; code: string | null }) {
  const { t } = useI18n();
  const named = () => ({ name: props.service.name });
  const failureText = (code: string) => {
    const own = Object.hasOwn(OUTCOME_TEXTS, code) ? OUTCOME_TEXTS[code] : undefined;
    return own ? t(own, named()) : errorText(t, code);
  };

  return (
    <Outcome>
      <Show
        when={props.code}
        fallback={
          <Alert tone="success">
            <p>{t('services.connected', named())}</p>
          </Alert>
        }
      >
        {(code) => (
          <Alert tone="error" title={t('services.failedTitle')}>
            <p>{failureText(code())}</p>
          </Alert>
        )}
      </Show>
    </Outcome>
  );
}

function ServiceCard(props: {
  service: Service;
  subscription: Subscription | undefined;
  onDisconnected: () => void;
}) {
  const { t, locale } = useI18n();
  const [confirming, setConfirming] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  // The code of the last failed call, worded at render so it follows a language switch
  const [failure, setFailure] = createSignal<string>();
  let connectButton: HTMLButtonElement | undefined;
  let disconnectButton: HTMLButtonElement | undefined;
  let question: HTMLParagraphElement | undefined;

  // Back from the provider's page can restore this page as it was left, busy: it must answer presses again
  onMount(() => {
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) setBusy(false);
    };
    window.addEventListener('pageshow', restored);
    onCleanup(() => window.removeEventListener('pageshow', restored));
  });

  const headingId = () => `service-${props.service.id}`;
  const named = () => ({ name: props.service.name });
  const connectedSince = (subscription: Subscription) =>
    t('services.connectedSince', {
      date: new Intl.DateTimeFormat(locale(), { dateStyle: 'long' }).format(
        new Date(subscription.connectedAt),
      ),
    });

  async function connect() {
    setBusy(true);
    setFailure(undefined);
    let url: string;
    try {
      ({ url } = await call(
        api.POST('/services/{service}/connect', {
          params: { path: { service: props.service.id } },
        }),
      ));
    } catch (error) {
      setFailure(toRequestError(error).code);
      setBusy(false);
      return;
    }
    try {
      // Stays busy: the page is being replaced by the provider's
      leaveTo(url);
    } catch {
      setFailure('UNKNOWN');
      setBusy(false);
    }
  }

  function askToDisconnect() {
    setFailure(undefined);
    setConfirming(true);
    // Read first, so a screen reader hears what the next button does (WCAG 2.4.3)
    question?.focus();
  }

  function cancel() {
    // Too late once the server is asked: the answer decides what the card shows
    if (busy()) return;
    setConfirming(false);
    disconnectButton?.focus();
  }

  async function disconnect() {
    setBusy(true);
    try {
      await call(
        api.DELETE('/subscriptions/{service}', { params: { path: { service: props.service.id } } }),
      );
      props.onDisconnected();
    } catch (error) {
      const code = toRequestError(error).code;
      // Already gone (another tab, an expired account): the screen catches up with the server
      if (code === 'NOT_CONNECTED') props.onDisconnected();
      else setFailure(code);
    }
    setBusy(false);
    setConfirming(false);
    // The pressed button is gone: focus goes to the button that replaced it, never to the page
    (props.subscription ? disconnectButton : connectButton)?.focus();
  }

  return (
    <article class={styles.service} aria-labelledby={headingId()}>
      <h2 id={headingId()} class={styles.name}>
        {props.service.name}
      </h2>
      <p class={styles.description}>{props.service.description[locale()]}</p>

      <Show
        when={props.service.auth === 'oauth2'}
        fallback={<p class={styles.state}>{t('services.noAccount')}</p>}
      >
        <p class={styles.state}>
          {props.subscription ? connectedSince(props.subscription) : t('services.notConnected')}
        </p>
        <Show when={failure()}>
          {(code) => (
            <Alert tone="error">
              <p>{errorText(t, code())}</p>
            </Alert>
          )}
        </Show>
        <Show
          when={confirming()}
          fallback={
            <div class={styles.buttons}>
              <Show
                when={props.subscription}
                fallback={
                  <Button
                    ref={connectButton}
                    aria-label={t('services.connectNamed', named())}
                    busy={busy()}
                    onClick={() => void connect()}
                  >
                    {t('services.connect')}
                  </Button>
                }
              >
                <Button
                  ref={disconnectButton}
                  variant="secondary"
                  aria-label={t('services.disconnectNamed', named())}
                  onClick={askToDisconnect}
                >
                  {t('services.disconnect')}
                </Button>
              </Show>
            </div>
          }
        >
          <div class={styles.confirm}>
            <p ref={question} tabIndex={-1} class={styles.question}>
              {t('services.confirmDisconnect', named())}
            </p>
            <div class={styles.buttons}>
              <Button
                variant="danger"
                aria-label={t('services.disconnectNamed', named())}
                busy={busy()}
                onClick={() => void disconnect()}
              >
                {t('services.disconnect')}
              </Button>
              <Button variant="secondary" onClick={cancel}>
                {t('services.cancel')}
              </Button>
            </div>
          </div>
        </Show>
      </Show>

      <NodeList title={t('services.actions')} nodes={props.service.actions} />
      <NodeList title={t('services.reactions')} nodes={props.service.reactions} />
    </article>
  );
}

/** The Actions or REActions of a Service: each label with what it does, in the current language. */
function NodeList(props: { title: string; nodes: readonly ServiceNode[] }) {
  const { t, locale } = useI18n();
  return (
    <section class={styles.nodes}>
      <h3 class={styles.nodesTitle}>{props.title}</h3>
      <Show
        when={props.nodes.length > 0}
        fallback={<p class={styles.none}>{t('services.none')}</p>}
      >
        <ul class={styles.nodeList}>
          <For each={props.nodes}>
            {(node) => (
              <li>
                <strong>{node.label[locale()]}</strong>
                <span class={styles.nodeDescription}>{node.description[locale()]}</span>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </section>
  );
}
