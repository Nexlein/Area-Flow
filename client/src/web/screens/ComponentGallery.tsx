// Example screen of the web client: every shared component in use, the pattern a slice copies for its own screens.
import { createSignal, Show } from 'solid-js';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Alert } from '../../shared/ui/Alert.tsx';
import { Button } from '../../shared/ui/Button.tsx';
import { Form, type FormError } from '../../shared/ui/Form.tsx';
import { LanguageSwitcher } from '../../shared/ui/LanguageSwitcher.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { SelectField } from '../../shared/ui/SelectField.tsx';
import { TextField } from '../../shared/ui/TextField.tsx';
import { Toggle } from '../../shared/ui/Toggle.tsx';
import styles from './ComponentGallery.module.css';

/** The answer of the stand-in server: error codes, which the screen turns into texts in the current language. */
interface SaveAnswer {
  errors: { field: 'name'; code: 'nameMissing' }[];
}

const SERVER_DELAY_MS = 400;

/** Stands in for the profile endpoint: validation belongs to the server; this only shows the busy and error states. */
async function saveProfile(profile: { name: string }): Promise<SaveAnswer> {
  await new Promise((resolve) => setTimeout(resolve, SERVER_DELAY_MS));
  return { errors: profile.name.trim() === '' ? [{ field: 'name', code: 'nameMissing' }] : [] };
}

export function ComponentGallery() {
  const { t } = useI18n();
  const [name, setName] = createSignal('');
  const [email, setEmail] = createSignal('');
  const [digest, setDigest] = createSignal('weekly');
  const [notify, setNotify] = createSignal(true);
  const [answer, setAnswer] = createSignal<SaveAnswer>({ errors: [] });
  const [savedFor, setSavedFor] = createSignal<string>();

  // Texts built from the codes at render time, so the messages follow a language switch
  const errors = (): FormError[] =>
    answer().errors.map(({ field, code }) => ({ field, message: t(`gallery.form.${code}`) }));

  // Async: the Form stays busy until the answer is in, then moves focus to the errors if any
  async function save() {
    setSavedFor(undefined);
    const result = await saveProfile({ name: name() });
    setAnswer(result);
    if (result.errors.length === 0) setSavedFor(name().trim());
  }

  return (
    <Page title={t('gallery.title')}>
      <p class={styles.intro}>{t('gallery.intro')}</p>
      <LanguageSwitcher />

      <section class={styles.section} aria-labelledby="gallery-buttons">
        <h2 id="gallery-buttons" class={styles.heading}>
          {t('gallery.buttons.title')}
        </h2>
        <div class={styles.row}>
          <Button>{t('gallery.buttons.primary')}</Button>
          <Button variant="secondary">{t('gallery.buttons.secondary')}</Button>
          <Button variant="danger">{t('gallery.buttons.danger')}</Button>
          <Button busy>{t('gallery.buttons.busy')}</Button>
        </div>
      </section>

      <section class={styles.section} aria-labelledby="gallery-alerts">
        <h2 id="gallery-alerts" class={styles.heading}>
          {t('gallery.alerts.title')}
        </h2>
        <Alert tone="info">{t('gallery.alerts.info')}</Alert>
        <Alert tone="success">{t('gallery.alerts.success')}</Alert>
        <Alert tone="warning" title={t('gallery.alerts.warningTitle')}>
          {t('gallery.alerts.warning')}
        </Alert>
        <Alert tone="error">{t('gallery.alerts.error')}</Alert>
      </section>

      <section class={styles.section} aria-labelledby="gallery-form">
        <h2 id="gallery-form" class={styles.heading}>
          {t('gallery.form.title')}
        </h2>
        <Form onSubmit={save} errors={errors()} aria-labelledby="gallery-form">
          <TextField
            name="name"
            label={t('gallery.form.name')}
            hint={t('gallery.form.nameHint')}
            required
            autocomplete="nickname"
            value={name()}
            onInput={(event) => setName(event.currentTarget.value)}
          />
          <TextField
            name="email"
            type="email"
            label={t('gallery.form.email')}
            autocomplete="email"
            value={email()}
            onInput={(event) => setEmail(event.currentTarget.value)}
          />
          <SelectField
            name="digest"
            label={t('gallery.form.digest')}
            value={digest()}
            onChange={(event) => setDigest(event.currentTarget.value)}
            options={[
              { value: 'never', label: t('gallery.form.digestNever') },
              { value: 'daily', label: t('gallery.form.digestDaily') },
              { value: 'weekly', label: t('gallery.form.digestWeekly') },
            ]}
          />
          <Toggle
            name="notify"
            label={t('gallery.form.notify')}
            hint={t('gallery.form.notifyHint')}
            checked={notify()}
            onChange={setNotify}
          />
          <Button type="submit">{t('gallery.form.save')}</Button>
        </Form>
        <Show when={savedFor()}>
          {(who) => <Alert tone="success">{t('gallery.saved', { name: who() })}</Alert>}
        </Show>
      </section>
    </Page>
  );
}
