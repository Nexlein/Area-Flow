// Tests of the site footer: its columns as named navigation, links for who is visiting, and the language picker.
import { render, screen, within } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { session } from '../src/shared/session/session.ts';
import { App } from '../src/web/App.tsx';
import { about } from './support/builderAbout.ts';
import { json, stubServer } from './support/server.ts';

function openHome(): void {
  stubServer(() => json(200, about));
  window.history.replaceState({}, '', '/');
  render(() => <App />);
}

/** Each column's links, by the column's heading. */
function columns(): Record<string, string[]> {
  const footer = screen.getByRole('contentinfo');
  return Object.fromEntries(
    within(footer)
      .getAllByRole('navigation')
      .map((column) => [
        column.getAttribute('aria-label') ?? within(column).getByRole('heading').textContent,
        within(column)
          .getAllByRole('link')
          .map((link) => `${link.textContent} ${link.getAttribute('href')}`),
      ]),
  );
}

test('a visitor sees the way in; each column is a navigation named by its heading', () => {
  openHome();

  expect(columns()).toEqual({
    Product: ['Get started /register', 'Log in /login'],
    Design: [
      'Design system /design-system',
      'Foundations /design-system/colours',
      'Components /design-system/buttons',
    ],
  });
  expect(screen.getByRole('navigation', { name: 'Product' })).toBeInTheDocument();
  // The children sit in a list of their own, inside their parent's item
  const parent = screen.getByRole('link', { name: 'Design system' }).closest('li');
  expect(within(parent ?? document.body).getAllByRole('list')).toHaveLength(1);
});

test('a member sees their workflows instead of the way in', () => {
  session.start('a-token');
  openHome();

  expect(columns()['Product']).toEqual(['Workflows /workflows']);
});

test('the language picker switches every text, and names each language in itself', async () => {
  openHome();
  const picker = screen.getByRole('combobox', { name: 'Language' });
  expect(within(picker).getByRole('option', { name: 'Français' })).toHaveAttribute('lang', 'fr');

  await userEvent.selectOptions(picker, 'fr');
  expect(document.documentElement).toHaveAttribute('lang', 'fr');
  expect(screen.getByRole('combobox', { name: 'Langue' })).toHaveValue('fr');
  expect(screen.getByRole('navigation', { name: 'Produit' })).toBeInTheDocument();
  expect(localStorage.getItem('area-flow.locale')).toBe('fr');
});
