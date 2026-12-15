// Tests of the form fields: label, hint, error and required state reach assistive technology, in both languages.
import { screen } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { createSignal } from 'solid-js';
import { expect, test, vi } from 'vitest';
import { SelectField } from '../../src/shared/ui/SelectField.tsx';
import { TextField } from '../../src/shared/ui/TextField.tsx';
import { expectAccessible } from '../support/axe.ts';
import { renderWithI18n } from '../support/render.tsx';

test('a text field is named by its label and described by its hint', () => {
  renderWithI18n(() => (
    <TextField label="Display name" hint="Shown on your workflows." name="name" />
  ));

  const input = screen.getByRole('textbox', { name: 'Display name' });
  expect(input).toHaveAccessibleDescription('Shown on your workflows.');
  expect(input).toBeValid();
});

test('a required field says so in text, without repeating it in the name read aloud', () => {
  renderWithI18n(() => <TextField label="Email" type="email" required />);

  expect(screen.getByRole('textbox', { name: 'Email' })).toBeRequired();
  expect(screen.getByText('(required)')).toBeVisible();
});

test('a field with an error is invalid and its error is read with the hint', () => {
  renderWithI18n(() => (
    <TextField label="Display name" hint="Shown on your workflows." error="Enter a display name" />
  ));

  const input = screen.getByRole('textbox', { name: 'Display name' });
  expect(input).toBeInvalid();
  expect(input).toHaveAccessibleDescription('Shown on your workflows. Error: Enter a display name');
});

test('the error disappears from the field once it is fixed', () => {
  const [error, setError] = createSignal<string>();
  setError('Enter a display name');
  renderWithI18n(() => <TextField label="Display name" error={error()} />);

  setError(undefined);

  const input = screen.getByRole('textbox', { name: 'Display name' });
  expect(input).toBeValid();
  expect(input).not.toHaveAccessibleDescription();
});

test('a select field shows the chosen option and reports a new choice', async () => {
  const change = vi.fn(
    (event: Event & { currentTarget: HTMLSelectElement }) => event.currentTarget.value,
  );
  renderWithI18n(() => (
    <SelectField
      label="Summary email"
      value="weekly"
      onChange={change}
      options={[
        { value: 'never', label: 'Never' },
        { value: 'weekly', label: 'Every week' },
      ]}
    />
  ));
  const select = screen.getByRole('combobox', { name: 'Summary email' });
  expect(select).toHaveValue('weekly');

  await userEvent.selectOptions(select, 'Never');

  expect(change).toHaveLastReturnedWith('never');
});

test('fields pass the accessibility check, valid or not', async () => {
  const { container } = renderWithI18n(() => (
    <>
      <TextField label="Display name" hint="Shown on your workflows." required />
      <TextField label="Email" type="email" error="Enter an email address" />
      <SelectField
        label="Language"
        value="fr"
        options={[{ value: 'fr', label: 'Français', lang: 'fr' }]}
      />
    </>
  ));

  await expectAccessible(container);
});
