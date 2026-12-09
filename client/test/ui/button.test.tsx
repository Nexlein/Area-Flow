// Tests of Button: a safe default type, a busy state that keeps focus but ignores presses, and no accessibility violation.
import { screen } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { Button } from '../../src/shared/ui/Button.tsx';
import { expectAccessible } from '../support/axe.ts';
import { renderWithI18n } from '../support/render.tsx';

test('a button does not submit the form around it unless it is a submit button', async () => {
  const submit = vi.fn((event: SubmitEvent) => event.preventDefault());
  renderWithI18n(() => (
    <form onSubmit={submit}>
      <Button>Cancel</Button>
    </form>
  ));

  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

  expect(submit).not.toHaveBeenCalled();
});

test('pressing a button runs its action, with the mouse or the keyboard', async () => {
  const action = vi.fn();
  renderWithI18n(() => <Button onClick={action}>Save changes</Button>);

  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await userEvent.keyboard('{Enter}');

  expect(action).toHaveBeenCalledTimes(2);
});

test('a busy button stays focusable, reports itself unavailable and ignores presses', async () => {
  const action = vi.fn();
  renderWithI18n(() => (
    <Button busy onClick={action}>
      Saving
    </Button>
  ));
  const button = screen.getByRole('button', { name: 'Saving' });

  await userEvent.tab();
  expect(button).toHaveFocus();
  expect(button).toHaveAttribute('aria-disabled', 'true');

  await userEvent.click(button);
  await userEvent.keyboard('{Enter}');
  expect(action).not.toHaveBeenCalled();
});

test('every variant passes the accessibility check', async () => {
  const { container } = renderWithI18n(() => (
    <>
      <Button>Save changes</Button>
      <Button variant="secondary">Cancel</Button>
      <Button variant="danger">Disconnect</Button>
      <Button busy>Saving</Button>
    </>
  ));

  await expectAccessible(container);
});
