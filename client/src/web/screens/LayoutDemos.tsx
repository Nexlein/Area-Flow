// Sample screens, one per layout: real shared components inside each layout, which the layout gallery previews and tests render.
import { createSignal, For } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Form } from '../../shared/ui/Form.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';
import { Toggle } from '../../shared/ui/Toggle.tsx';
import { CenteredLayout } from '../layout/CenteredLayout.tsx';
import { ListLayout } from '../layout/ListLayout.tsx';
import { SidebarLayout } from '../layout/SidebarLayout.tsx';
import styles from './LayoutDemos.module.css';

/** A form in the centred layout, the shape of a login or account screen. */
export function CenteredDemo() {
  const { t } = useI18n();

  return (
    <CenteredLayout title={t('layouts.centered.name')}>
      <Form onSubmit={() => undefined}>
        <TextField
          name="email"
          type="email"
          label={t('account.email')}
          autocomplete="email"
          required
        />
        <TextField
          name="password"
          type="password"
          label={t('account.password')}
          autocomplete="current-password"
          required
        />
        <Button type="submit">{t('layouts.centered.submit')}</Button>
      </Form>
    </CenteredLayout>
  );
}

/** One line of the sample list: a switch the row owns, named for the workflow, with when it last ran as its hint. */
function SampleRow(props: { name: string }) {
  const { t } = useI18n();
  const [on, setOn] = createSignal(true);

  return (
    <li class={styles.row}>
      <Toggle label={props.name} hint={t('layouts.list.lastRun')} checked={on()} onChange={setOn} />
    </li>
  );
}

/** A list in the list layout: the title with its action, a search, and the rows. */
export function ListDemo() {
  const { t } = useI18n();
  const names = () => [t('layouts.list.row1'), t('layouts.list.row2'), t('layouts.list.row3')];

  return (
    <ListLayout
      title={t('layouts.list.name')}
      action={<Button>{t('layouts.list.action')}</Button>}
      toolbar={<TextField type="search" label={t('layouts.list.search')} />}
    >
      <ul class={styles.rows}>
        <For each={names()}>{(name) => <SampleRow name={name} />}</For>
      </ul>
    </ListLayout>
  );
}

/** Content in the sidebar layout, the shape of the logged-in app. Its links go to screens that exist. */
export function SidebarDemo() {
  const { t } = useI18n();

  return (
    <SidebarLayout
      title={t('layouts.sidebar.name')}
      navLabel={t('layouts.sidebar.navLabel')}
      items={[
        { href: '/', label: t('layouts.nav.account'), end: true },
        { href: '/components', label: t('layouts.nav.components') },
        // This very screen, so the demo shows how the current link is marked
        { href: '/layout/sidebar', label: t('layouts.nav.layouts') },
      ]}
    >
      <p class={styles.body}>{t('layouts.sidebar.body')}</p>
      <Alert tone="info">{t('layouts.sidebar.alert')}</Alert>
    </SidebarLayout>
  );
}
