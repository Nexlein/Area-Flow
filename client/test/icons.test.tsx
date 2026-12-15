// Tests of the icon gallery: it lists every icon of the shared list by name, in both languages, without accessibility violations.
import { screen, within } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { iconNames } from '../src/shared/ui/icons.ts';
import { IconGallery } from '../src/web/screens/IconGallery.tsx';
import { expectAccessible } from './support/axe.ts';
import { renderWithI18n } from './support/render.tsx';

test('the gallery shows every icon of the list with its name', () => {
  renderWithI18n(() => <IconGallery />);

  const items = within(screen.getByRole('list')).getAllByRole('listitem');
  expect(items.map((item) => item.textContent)).toEqual(iconNames);
});

test('the screen passes the page-level accessibility check', async () => {
  const { container } = renderWithI18n(() => <IconGallery />);

  expect(screen.getByRole('heading', { level: 1, name: 'Icons' })).toBeInTheDocument();
  await expectAccessible(container, { page: true });
});

test('the icon-only button keeps its name when the language changes', async () => {
  renderWithI18n(() => <IconGallery />);
  expect(screen.getAllByRole('button', { name: 'Delete workflow' })).toHaveLength(2);

  // The list is the same in every language: only the texts around it change
  await userEvent.selectOptions(screen.getByRole('combobox'), 'fr');

  expect(screen.getByRole('heading', { level: 1, name: 'Icônes' })).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: 'Supprimer le workflow' })).toHaveLength(2);
});
