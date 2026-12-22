// The site footer, the same on every page that has one: a night panel with the columns of footerLinks.ts, then the
// copyright and the language picker.
import { A } from '@solidjs/router';
import { createUniqueId, For, Show } from 'solid-js';
import { Surface } from '../../shared/design/Surface.tsx';
import { isLocale, localeNames, useI18n, type Locale } from '../../shared/i18n/i18n.tsx';
import { session } from '../../shared/session/session.ts';
import { footerColumns, type FooterLink } from './footerLinks.ts';
import styles from './SiteFooter.module.css';

/** Whether the visitor sees a link, by whether they are logged in. */
function shown(link: FooterLink): boolean {
  if (link.audience === undefined) return true;
  return link.audience === (session.isLoggedIn() ? 'member' : 'guest');
}

function Links(props: { links: readonly FooterLink[] }) {
  const { t } = useI18n();

  return (
    <ul class={styles.links}>
      <For each={props.links.filter(shown)}>
        {(link) => (
          <li>
            <A href={link.href} class={styles.link} end>
              {t(link.label)}
            </A>
            <Show when={link.children?.length}>
              <Links links={link.children ?? []} />
            </Show>
          </li>
        )}
      </For>
    </ul>
  );
}

export function SiteFooter(props: { class?: string }) {
  const { t, locale, setLocale } = useI18n();
  const language = createUniqueId();
  // Reactive, so a column whose links are all for guests disappears at login
  const columns = () =>
    footerColumns
      .map((column) => ({ ...column, groups: column.groups.filter((group) => group.some(shown)) }))
      .filter((column) => column.groups.length > 0);

  return (
    // A footer outside main is the contentinfo landmark: a screen reader's way to jump to the end of the page
    <Surface
      as="footer"
      tone="night"
      class={[styles.footer, props.class].filter(Boolean).join(' ')}
    >
      <div class={styles.columns}>
        <For each={columns()}>
          {(column) => {
            const heading = createUniqueId();
            return (
              <nav class={styles.column} aria-labelledby={heading}>
                <h2 id={heading} class={styles.title}>
                  {t(column.title)}
                </h2>
                <For each={column.groups}>{(group) => <Links links={group} />}</For>
              </nav>
            );
          }}
        </For>
      </div>
      <div class={styles.bottom}>
        <p class={styles.copyright}>
          © {new Date().getFullYear()} {t('app.footer')}
        </p>
        <div class={styles.language}>
          <label for={language} class="visually-hidden">
            {t('ui.language.label')}
          </label>
          <select
            id={language}
            class={styles.select}
            value={locale()}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (isLocale(next)) setLocale(next);
            }}
          >
            <For each={Object.entries(localeNames) as [Locale, string][]}>
              {([code, name]) => (
                // Each language named in itself, and marked as such so a screen reader says it in its own voice
                <option value={code} lang={code}>
                  {name}
                </option>
              )}
            </For>
          </select>
        </div>
      </div>
    </Surface>
  );
}
