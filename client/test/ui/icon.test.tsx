// Tests of Icon and its list: decorative unless labelled, an icon-only button keeps its name, and every listed icon draws something.
import { screen } from '@solidjs/testing-library';
import { expect, test } from 'vitest';
import { Button } from '../../src/shared/ui/Button.tsx';
import { Icon } from '../../src/shared/ui/Icon.tsx';
import { iconNames, icons } from '../../src/shared/ui/icons.ts';
import { expectAccessible } from '../support/axe.ts';
import { renderWithI18n } from '../support/render.tsx';

test('an icon is hidden from screen readers by default', () => {
  const { container } = renderWithI18n(() => <Icon name="trash" />);

  expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
});

test('a labelled icon is an image with that name', () => {
  renderWithI18n(() => <Icon name="trash" label="Delete" />);

  expect(screen.getByRole('img', { name: 'Delete' })).toBeInTheDocument();
});

test('an icon-only button is named by its icon, and an icon beside a text adds nothing to the name', async () => {
  const { container } = renderWithI18n(() => (
    <>
      <Button>
        <Icon name="trash" label="Delete workflow" />
      </Button>
      <Button>
        <Icon name="plus" />
        Add a step
      </Button>
    </>
  ));

  expect(screen.getByRole('button', { name: 'Delete workflow' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Add a step' })).toBeInTheDocument();
  await expectAccessible(container);
});

test('every icon of the list draws at least one path, and the names are listed once', () => {
  for (const name of iconNames) expect(icons[name].length).toBeGreaterThan(0);
  expect(new Set(iconNames).size).toBe(Object.keys(icons).length);
});

test('an unknown name is refused by the typechecker', () => {
  // @ts-expect-error `rocket` is not in the list: this line fails the typecheck when it becomes valid
  renderWithI18n(() => <Icon name="rocket" />);
});
