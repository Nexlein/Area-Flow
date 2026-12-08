// Tests of the example screen: the shared components work together on a whole page, in both languages, without accessibility violations.
import { screen, waitFor } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { ComponentGallery } from '../src/web/screens/ComponentGallery.tsx';
import { expectAccessible } from './support/axe.ts';
import { renderWithI18n } from './support/render.tsx';

const SUMMARY = { name: 'Fix the following to continue' };

/** Saves the profile and waits for the stand-in server's answer to put focus on the error summary. */
async function saveAndExpectSummary(): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));
  const summary = await screen.findByRole('group', SUMMARY);
  await waitFor(() => expect(summary).toHaveFocus());
  return summary;
}

test('the screen passes the page-level accessibility check', async () => {
  const { container } = renderWithI18n(() => <ComponentGallery />);

  expect(screen.getByRole('heading', { level: 1, name: 'Components' })).toBeInTheDocument();
  await expectAccessible(container, { page: true });
});

test('while the profile is saved, the save button is busy', async () => {
  renderWithI18n(() => <ComponentGallery />);
  const save = screen.getByRole('button', { name: 'Save profile' });

  await userEvent.click(save);

  expect(save).toHaveAttribute('aria-disabled', 'true');
  await waitFor(() => expect(save).not.toHaveAttribute('aria-disabled'));
});

test('saving without a display name leads to the summary, then to the field', async () => {
  const { container } = renderWithI18n(() => <ComponentGallery />);

  await saveAndExpectSummary();

  await userEvent.click(screen.getByRole('link', { name: 'Enter a display name' }));
  expect(screen.getByRole('textbox', { name: 'Display name' })).toHaveFocus();
  await expectAccessible(container, { page: true });
});

test('saving again without a fix leads to the summary again, and a later language switch leaves focus alone', async () => {
  renderWithI18n(() => <ComponentGallery />);
  await saveAndExpectSummary();
  await userEvent.click(screen.getByRole('textbox', { name: 'Email' }));

  await saveAndExpectSummary();

  const language = screen.getByRole('combobox', { name: 'Language' });
  await userEvent.selectOptions(language, 'Français');
  expect(language).toHaveFocus();
});

test('saving with a display name confirms it', async () => {
  renderWithI18n(() => <ComponentGallery />);

  await userEvent.type(screen.getByRole('textbox', { name: 'Display name' }), 'Ada');
  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

  expect(await screen.findByText('Profile saved for Ada.')).toBeInTheDocument();
  expect(screen.queryByRole('group', SUMMARY)).not.toBeInTheDocument();
});

test('switching to French relabels the whole screen, errors included', async () => {
  renderWithI18n(() => <ComponentGallery />);
  await saveAndExpectSummary();

  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'Français');

  expect(screen.getByRole('heading', { level: 1, name: 'Composants' })).toBeInTheDocument();
  expect(document.title).toBe('Composants – Area-Flow');
  expect(screen.getByRole('link', { name: 'Saisissez un nom affiché' })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Nom affiché' })).toHaveAccessibleDescription(
    'Visible des personnes avec qui vous partagez un workflow. Erreur : Saisissez un nom affiché',
  );
});
