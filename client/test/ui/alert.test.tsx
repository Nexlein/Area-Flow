// Tests of Alert: errors are announced at once, other messages politely, and each says its kind in words, not only in colour.
import { screen } from '@solidjs/testing-library';
import { expect, test } from 'vitest';
import { Alert } from '../../src/shared/ui/Alert.tsx';
import { expectAccessible } from '../support/axe.ts';
import { renderWithI18n } from '../support/render.tsx';

test('an error interrupts the screen reader and is read as an error', () => {
  renderWithI18n(() => <Alert tone="error">The Service refused the connection.</Alert>);

  expect(screen.getByRole('alert')).toHaveTextContent('Error: The Service refused the connection.');
});

test('information, success and warnings wait for the screen reader to finish', () => {
  renderWithI18n(() => (
    <>
      <Alert tone="info">Checked every five minutes.</Alert>
      <Alert tone="success">Workflow turned on.</Alert>
      <Alert tone="warning" title="Connection expiring">
        Connect it again within 3 days.
      </Alert>
    </>
  ));

  const [info, success, warning] = screen.getAllByRole('status');
  expect(info).toHaveTextContent('Information: Checked every five minutes.');
  expect(success).toHaveTextContent('Success: Workflow turned on.');
  expect(warning).toHaveTextContent(
    /^Warning: Connection expiring.*Connect it again within 3 days\.$/,
  );
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('every kind passes the accessibility check', async () => {
  const { container } = renderWithI18n(() => (
    <>
      <Alert tone="info">Checked every five minutes.</Alert>
      <Alert tone="success">Workflow turned on.</Alert>
      <Alert tone="warning">Connect it again within 3 days.</Alert>
      <Alert tone="error">The Service refused the connection.</Alert>
    </>
  ));

  await expectAccessible(container);
});
