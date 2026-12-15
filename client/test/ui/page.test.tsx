// Tests of Page and LanguageSwitcher: one main landmark with its h1 and tab title, and a language picker that relabels the page.
import { screen } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { createSignal } from 'solid-js';
import { expect, test } from 'vitest';
import { LanguageSwitcher } from '../../src/shared/ui/LanguageSwitcher.tsx';
import { Page } from '../../src/shared/ui/Page.tsx';
import { expectAccessible } from '../support/axe.ts';
import { renderWithI18n } from '../support/render.tsx';

test('a page is the main landmark, headed by its title, which also names the browser tab', () => {
  renderWithI18n(() => (
    <Page title="Services">
      <p>Connect your accounts.</p>
    </Page>
  ));

  expect(screen.getByRole('main')).toContainElement(
    screen.getByRole('heading', { level: 1, name: 'Services' }),
  );
  expect(document.title).toBe('Services – Area-Flow');
});

test('the main action sits on the same row as the title', () => {
  renderWithI18n(() => (
    <Page title="Workflows" width="wide" actions={<button type="button">New workflow</button>}>
      {null}
    </Page>
  ));

  const title = screen.getByRole('heading', { level: 1, name: 'Workflows' });
  expect(screen.getByRole('button', { name: 'New workflow' }).parentElement).toBe(
    title.parentElement,
  );
});

test('the tab title follows the page title', () => {
  const [title, setTitle] = createSignal('Services');
  renderWithI18n(() => <Page title={title()}>{null}</Page>);

  setTitle('Workflows');

  expect(document.title).toBe('Workflows – Area-Flow');
});

test('each language is offered in its own name and language', () => {
  renderWithI18n(() => <LanguageSwitcher />);

  const select = screen.getByRole('combobox', { name: 'Language' });
  expect(select).toHaveValue('en');
  expect(screen.getByRole('option', { name: 'Français' })).toHaveAttribute('lang', 'fr');
});

test('choosing a language relabels the page and sets its language', async () => {
  renderWithI18n(() => <LanguageSwitcher />);

  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'Français');

  expect(screen.getByRole('combobox', { name: 'Langue' })).toHaveValue('fr');
  expect(document.documentElement).toHaveAttribute('lang', 'fr');
});

test('a page with its language picker passes the page-level accessibility check', async () => {
  const { container } = renderWithI18n(() => (
    <Page title="Services">
      <LanguageSwitcher />
    </Page>
  ));

  await expectAccessible(container, { page: true });
});
