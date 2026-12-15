// Tests of Toggle: a named switch, operable with the keyboard, that shows the state its owner holds rather than its own.
import { screen } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { createSignal } from 'solid-js';
import { expect, test, vi } from 'vitest';
import { Toggle } from '../../src/shared/ui/Toggle.tsx';
import { expectAccessible } from '../support/axe.ts';
import { renderWithI18n } from '../support/render.tsx';

test('a toggle is a switch named by its label and described by its hint', () => {
  renderWithI18n(() => (
    <Toggle
      label="Email me when a run fails"
      hint="At most one email per hour."
      checked={false}
      onChange={() => {}}
    />
  ));

  const toggle = screen.getByRole('switch', { name: 'Email me when a run fails' });
  expect(toggle).not.toBeChecked();
  expect(toggle).toHaveAccessibleDescription('At most one email per hour.');
});

test('Space flips the switch through its owner', async () => {
  const [checked, setChecked] = createSignal(false);
  renderWithI18n(() => <Toggle label="Workflow on" checked={checked()} onChange={setChecked} />);

  await userEvent.tab();
  await userEvent.keyboard(' ');

  expect(screen.getByRole('switch', { name: 'Workflow on' })).toBeChecked();
});

test('the switch keeps the owner state when the owner has not accepted the change yet', async () => {
  // A screen that waits for the server before turning a workflow on
  const change = vi.fn();
  renderWithI18n(() => <Toggle label="Workflow on" checked={false} onChange={change} />);

  await userEvent.click(screen.getByRole('switch', { name: 'Workflow on' }));

  expect(change).toHaveBeenCalledWith(true);
  expect(screen.getByRole('switch', { name: 'Workflow on' })).not.toBeChecked();
});

test('toggles pass the accessibility check, on or off', async () => {
  const { container } = renderWithI18n(() => (
    <>
      <Toggle label="Workflow on" checked onChange={() => {}} />
      <Toggle
        label="Email me when a run fails"
        hint="At most one email per hour."
        checked={false}
        onChange={() => {}}
      />
    </>
  ));

  await expectAccessible(container);
});
