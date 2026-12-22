// Components parts of the design-system site: each component in the variants and states the screens use, with the code that draws it.
import { createSignal, createUniqueId } from 'solid-js';
import { Alert } from '../../../shared/design/Alert.tsx';
import { Button } from '../../../shared/design/Button.tsx';
import { Card } from '../../../shared/design/Card.tsx';
import { Dialog } from '../../../shared/design/Dialog.tsx';
import { Form } from '../../../shared/design/Form.tsx';
import { NavBar } from '../../../shared/design/NavBar.tsx';
import { Surface } from '../../../shared/design/Surface.tsx';
import { Switch } from '../../../shared/design/Switch.tsx';
import { TextField } from '../../../shared/design/TextField.tsx';
import { ThemeToggle } from '../../../shared/design/ThemeToggle.tsx';
import { useI18n } from '../../../shared/i18n/i18n.tsx';
import { ServiceChain } from '../ServiceChain.tsx';
import { ServiceLogo } from '../ServiceLogo.tsx';
import styles from './designSystem.module.css';
import { DsPage, Specimen } from './kit.tsx';

export function Buttons() {
  const { t } = useI18n();
  return (
    <DsPage title={t('ds.buttons.title')} lead={t('ds.buttons.lead')}>
      <Specimen
        title={t('ds.buttons.variants')}
        code={
          '<Button>…</Button>\n<Button variant="secondary">…</Button>\n<Button variant="danger">…</Button>'
        }
      >
        <Button>{t('ds.buttons.primary')}</Button>
        <Button variant="secondary">{t('ds.buttons.secondary')}</Button>
        <Button variant="danger">{t('ds.buttons.danger')}</Button>
      </Specimen>
      <Specimen
        title={t('ds.buttons.onSky')}
        code={'<Surface tone="sky">\n  <Button variant="glass">…</Button>\n</Surface>'}
      >
        {/* Glass only reads over colour: shown on the sky it is made for */}
        <Surface tone="sky" class={styles.stretch}>
          <div class={styles.row}>
            <Button variant="glass">{t('login.title')}</Button>
            <Button>{t('home.start')}</Button>
          </div>
        </Surface>
      </Specimen>
      <Specimen title={t('ds.buttons.theme')} code={'<ThemeToggle />'}>
        {/* The bar's theme button: a real one, so pressing it here switches the whole site */}
        <Surface tone="sky" class={styles.stretch}>
          <div class={styles.row}>
            <ThemeToggle />
            <p class={styles.step}>{t('ds.buttons.themeText')}</p>
          </div>
        </Surface>
      </Specimen>
      <Specimen
        title={t('ds.buttons.states')}
        code={'<Button busy>…</Button>\n<Button variant="secondary" disabled>…</Button>'}
      >
        <Button busy>{t('ds.buttons.busy')}</Button>
        <Button variant="secondary" disabled>
          {t('ds.buttons.disabled')}
        </Button>
      </Specimen>
    </DsPage>
  );
}

export function Surfaces() {
  const { t } = useI18n();
  return (
    <DsPage title={t('ds.surfaces.title')} lead={t('ds.surfaces.lead')}>
      <Specimen
        title={t('ds.surfaces.tones')}
        code={
          '<Surface>…</Surface>\n<Surface tone="sunken">…</Surface>\n<Surface tone="sky">…</Surface>\n<Surface tone="night">…</Surface>'
        }
      >
        <div class={styles.grid}>
          <Surface class={styles.stretch}>
            <code class={styles.label}>tone="surface"</code>
          </Surface>
          <Surface tone="sunken" class={styles.stretch}>
            <code class={styles.label}>tone="sunken"</code>
          </Surface>
          <Surface tone="sky" class={styles.stretch}>
            <code class={styles.label}>tone="sky"</code>
          </Surface>
          <Surface tone="night" class={styles.stretch}>
            <code class={styles.label}>tone="night"</code>
          </Surface>
        </div>
      </Specimen>
      <Specimen
        title={t('ds.surfaces.nested')}
        code={'<Surface>\n  <Surface tone="sunken">…</Surface>\n</Surface>'}
      >
        <Surface class={styles.stretch}>
          <div class={styles.plain}>
            <p class={styles.step}>{t('ds.surfaces.nestedOuter')}</p>
            <Surface tone="sunken">{t('ds.surfaces.nestedInner')}</Surface>
          </div>
        </Surface>
      </Specimen>
      <Specimen
        title={t('ds.surfaces.dialog')}
        code={
          '<Dialog open={open()} onClose={close} labelledBy="title">\n  <h2 id="title">…</h2>\n</Dialog>'
        }
      >
        <DialogSpecimen />
      </Specimen>
    </DsPage>
  );
}

function DialogSpecimen() {
  const { t } = useI18n();
  const [open, setOpen] = createSignal(false);
  const titleId = createUniqueId();
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} aria-haspopup="dialog">
        {t('ds.surfaces.dialogOpen')}
      </Button>
      <Dialog open={open()} onClose={() => setOpen(false)} labelledBy={titleId}>
        <div class={styles.plain}>
          <h2 id={titleId}>{t('ds.surfaces.dialogTitle')}</h2>
          <p>{t('ds.surfaces.dialogText')}</p>
          <div>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {t('workflows.detail.close')}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

export function Services() {
  const { t } = useI18n();
  const github = { id: 'github', name: 'GitHub' };
  return (
    <DsPage title={t('ds.services.title')} lead={t('ds.services.lead')}>
      <Specimen
        title={t('ds.services.logo')}
        code={'<ServiceLogo service={{ id, name }} size="small" named />'}
      >
        <div class={styles.row}>
          <ServiceLogo service={github} size="small" named />
          <ServiceLogo service={github} size="medium" named />
          <ServiceLogo service={github} size="large" named />
          {/* A Service with no logo of its own: its first letter */}
          <ServiceLogo service={{ id: 'weather', name: 'Weather' }} size="medium" named />
        </div>
      </Specimen>
      <Specimen
        title={t('ds.services.chain')}
        code={'<ServiceChain services={[github, discord]} more={2} size="small" on="paper" />'}
      >
        <ServiceChain
          services={[github, { id: 'discord', name: 'Discord' }]}
          more={2}
          size="small"
          on="paper"
        />
      </Specimen>
    </DsPage>
  );
}

export function Cards() {
  const { t } = useI18n();
  return (
    <DsPage title={t('ds.cards.title')} lead={t('ds.cards.lead')}>
      <Specimen
        title={t('ds.cards.example')}
        code={'<Card title="Morning stand-up">\n  …\n</Card>'}
      >
        <div class={[styles.grid, styles.wideGrid].join(' ')}>
          <Card title={t('ds.cards.sample.name')}>
            <p class={styles.step}>
              <span class={styles.stepLabel}>{t('ds.cards.when')}</span>
              {t('ds.cards.sample.when')}
            </p>
            <p class={styles.step}>
              <span class={styles.stepLabel}>{t('ds.cards.then')}</span>
              {t('ds.cards.sample.then')}
            </p>
          </Card>
        </div>
      </Specimen>
    </DsPage>
  );
}

export function Forms() {
  const { t } = useI18n();
  // Specimens: submitting does nothing
  const nothing = () => undefined;
  return (
    <DsPage title={t('ds.forms.title')} lead={t('ds.forms.lead')}>
      <Specimen
        title={t('ds.forms.fields')}
        code={
          '<Form onSubmit={…} errors={…}>\n  <TextField name="email" type="email" label="…" />\n  <TextField name="password" type="password" label="…" />\n  <Button type="submit">…</Button>\n</Form>'
        }
      >
        <Form class={styles.form} aria-label={t('ds.forms.fields')} onSubmit={nothing}>
          <TextField name="email" type="email" label={t('account.email')} />
          <TextField name="password" type="password" label={t('account.password')} />
          <Button type="submit">{t('login.submit')}</Button>
        </Form>
      </Specimen>
      <Specimen
        title={t('ds.forms.errors')}
        code={"errors={[{ field: 'email', message: '…' }, { message: '…' }]}"}
      >
        <Form
          class={styles.form}
          aria-label={t('ds.forms.errors')}
          onSubmit={nothing}
          errors={[
            { field: 'email', message: t('account.emailInvalid') },
            { message: t('login.INVALID_CREDENTIALS') },
          ]}
        >
          <TextField name="email" type="email" label={t('account.email')} value="name@" />
          <Button type="submit">{t('login.submit')}</Button>
        </Form>
      </Specimen>
      <Specimen
        title={t('ds.forms.switch')}
        code={'<Switch label="…" checked={…} onChange={(requested) => …} />'}
      >
        <SwitchSpecimen />
      </Specimen>
      <Specimen title={t('ds.forms.alert')} code={'<Alert title="…">\n  <p>…</p>\n</Alert>'}>
        <div class={styles.form}>
          <Alert title={t('error.title')}>
            <p>{t('error.NETWORK')}</p>
            <Button variant="secondary">{t('resource.retry')}</Button>
          </Alert>
        </div>
      </Specimen>
    </DsPage>
  );
}

/** A switch that follows at once, as if the server accepted every change. */
function SwitchSpecimen() {
  const { t } = useI18n();
  const [on, setOn] = createSignal(true);
  return <Switch label={t('ds.forms.switchExample')} checked={on()} onChange={setOn} />;
}

export function Navigation() {
  const { t } = useI18n();
  return (
    <DsPage title={t('ds.navigation.title')} lead={t('ds.navigation.lead')}>
      <Specimen
        title={t('ds.navigation.bar')}
        code={'<NavBar label="Main" brand="Area-Flow" links={[{ href, label }]} actions={…} />'}
      >
        {/* The bar of the logged-in screens: until they are rebuilt, its links lead back here */}
        <div class={styles.stretch}>
          <NavBar
            label={t('ds.navigation.example')}
            brand="Area-Flow"
            links={[
              { href: '/workflows', label: t('nav.workflows') },
              { href: '/services', label: t('app.services') },
            ]}
            actions={<Button variant="secondary">{t('app.logout')}</Button>}
          />
        </div>
      </Specimen>
    </DsPage>
  );
}
