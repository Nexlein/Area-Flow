// Tests of Form: submission without reload, focus moved to the first error (a field's, else the form's), and no double submission.
import { screen, waitFor } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { createSignal } from 'solid-js';
import { expect, test, vi } from 'vitest';
import { Button } from '../../src/shared/ui/Button.tsx';
import { Form, type FormError } from '../../src/shared/ui/Form.tsx';
import { TextField } from '../../src/shared/ui/TextField.tsx';
import { expectAccessible } from '../support/axe.ts';
import { renderWithI18n } from '../support/render.tsx';

const nameMissing: FormError = { field: 'name', message: 'Enter a display name' };
const serverDown: FormError = { message: 'The server did not answer. Try again in a minute.' };

/**
 * A profile form whose submit sets the given errors, the way a screen sets the errors its API call returned.
 * `answer` stands for the server: the submit waits for it, so the test decides when the server answers.
 */
function renderProfileForm(errorsOnSubmit: FormError[], answer?: Promise<void>) {
  const [errors, setErrors] = createSignal<FormError[]>([]);
  const submit = vi.fn<(event: SubmitEvent) => Promise<void>>(async () => {
    await answer;
    setErrors(errorsOnSubmit);
  });
  const view = renderWithI18n(() => (
    <Form onSubmit={submit} errors={errors()} aria-label="Profile">
      <TextField label="Display name" name="name" />
      <TextField label="Email" name="email" type="email" />
      <Button type="submit">Save profile</Button>
    </Form>
  ));
  return { ...view, submit, setErrors };
}

test('submitting runs the action and does not reload the page', async () => {
  const { submit } = renderProfileForm([]);

  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

  expect(submit).toHaveBeenCalledOnce();
  expect(submit.mock.calls[0]?.[0]).toHaveProperty('defaultPrevented', true);
});

test('a field error shows on its field alone, and the field takes focus', async () => {
  renderProfileForm([nameMissing]);

  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

  expect(screen.getByRole('textbox', { name: 'Display name' })).toHaveFocus();
  expect(
    screen.queryByRole('group', { name: 'Fix the following to continue' }),
  ).not.toBeInTheDocument();
});

test('an error about the whole form shows above it and takes focus', async () => {
  renderProfileForm([serverDown]);

  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

  const box = screen.getByRole('group', { name: 'Fix the following to continue' });
  expect(box).toHaveFocus();
  expect(box).toHaveTextContent('The server did not answer. Try again in a minute.');
});

test('with both kinds, the field takes focus and the form error stays above', async () => {
  renderProfileForm([nameMissing, serverDown]);

  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

  expect(screen.getByRole('textbox', { name: 'Display name' })).toHaveFocus();
  const box = screen.getByRole('group', { name: 'Fix the following to continue' });
  expect(box).toHaveTextContent('The server did not answer. Try again in a minute.');
  expect(box).not.toHaveTextContent('Enter a display name');
});

test('an error whose field has no input here shows above the form and takes focus, never dropped', async () => {
  // A server rule on a value the form builds rather than types, such as a workflow's steps
  const stepsInvalid: FormError = { field: 'steps', message: 'Add at least one step' };
  renderProfileForm([stepsInvalid, nameMissing]);

  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

  const box = screen.getByRole('group', { name: 'Fix the following to continue' });
  expect(box).toHaveTextContent('Add at least one step');
  expect(box).not.toHaveTextContent('Enter a display name');
  // A field with an input still comes first
  expect(screen.getByRole('textbox', { name: 'Display name' })).toHaveFocus();
});

test('with only an error whose field has no input, the box takes focus', async () => {
  renderProfileForm([{ field: 'steps', message: 'Add at least one step' }]);

  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

  expect(screen.getByRole('group', { name: 'Fix the following to continue' })).toHaveFocus();
});

test('a field error also shows on its field, found by the field name', async () => {
  renderProfileForm([nameMissing]);

  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

  expect(screen.getByRole('textbox', { name: 'Display name' })).toBeInvalid();
  expect(screen.getByRole('textbox', { name: 'Display name' })).toHaveAccessibleDescription(
    'Error: Enter a display name',
  );
  expect(screen.getByRole('textbox', { name: 'Email' })).toBeValid();
});

test('errors that change without a submit, such as after a language switch, leave focus alone', async () => {
  const { setErrors } = renderProfileForm([]);
  const email = screen.getByRole('textbox', { name: 'Email' });
  await userEvent.click(email);

  setErrors([nameMissing]);

  expect(email).toHaveFocus();
});

test('errors that arrive with the server answer take focus then', async () => {
  const server = Promise.withResolvers<void>();
  renderProfileForm([nameMissing], server.promise);
  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

  server.resolve();

  const name = screen.getByRole('textbox', { name: 'Display name' });
  await waitFor(() => expect(name).toHaveFocus());
});

test('submitting again without a fix leads to the field again', async () => {
  renderProfileForm([nameMissing]);
  const save = screen.getByRole('button', { name: 'Save profile' });
  await userEvent.click(save);
  await userEvent.click(screen.getByRole('textbox', { name: 'Email' }));

  await userEvent.click(save);

  expect(screen.getByRole('textbox', { name: 'Display name' })).toHaveFocus();
});

test('while the server has not answered, the form ignores a new submission and its submit button is busy', async () => {
  const server = Promise.withResolvers<void>();
  const { submit } = renderProfileForm([], server.promise);
  const save = screen.getByRole('button', { name: 'Save profile' });
  await userEvent.click(save);

  await userEvent.type(screen.getByRole('textbox', { name: 'Display name' }), 'Ada{Enter}');
  await userEvent.click(save);
  expect(submit).toHaveBeenCalledOnce();
  expect(save).toHaveAttribute('aria-disabled', 'true');

  server.resolve();
  await waitFor(() => expect(save).not.toHaveAttribute('aria-disabled'));
});

test('a form with errors passes the accessibility check', async () => {
  const { container } = renderProfileForm([nameMissing, serverDown]);
  await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

  await expectAccessible(container);
});
