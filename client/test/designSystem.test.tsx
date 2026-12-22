// Tests of the design-system site and its components: every part opens and is accessible, the sidebar marks the open one, components behave.
import { render, screen } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { Button } from '../src/shared/design/Button.tsx';
import { Surface } from '../src/shared/design/Surface.tsx';
import { en } from '../src/shared/i18n/en.ts';
import { App } from '../src/web/App.tsx';
import { DS_PATH, groups, partPath, partTitle } from '../src/web/screens/designSystem/parts.ts';
import { expectAccessible } from './support/axe.ts';

const SLUGS = groups.flatMap((group) => group.slugs);

function open(path: string): ReturnType<typeof render> {
  window.history.replaceState({}, '', path);
  return render(() => <App />);
}

/** The links of the sidebar that say they are the current page. */
function currentLinks(): (string | null)[] {
  const sidebar = screen.getByRole('navigation', { name: 'Design system' });
  return [...sidebar.querySelectorAll('[aria-current="page"]')].map((link) => link.textContent);
}

test('the overview opens without an account, lists every part and passes the page-level accessibility check', async () => {
  const { container } = open(DS_PATH);

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Design system' }),
  ).toBeInTheDocument();
  expect(document.title).toBe('Design system – Area-Flow');
  const main = screen.getByRole('main');
  for (const slug of SLUGS) {
    expect(main.querySelector(`a[href="${partPath(slug)}"]`)).not.toBeNull();
  }
  expect(currentLinks()).toEqual(['Design system']);
  await expectAccessible(container, { page: true });
});

// One run per slug of parts.ts: a part listed in the sidebar without its route in routes.tsx fails here
test.each(SLUGS)(
  'the %s part opens at its address, marked current, and passes the accessibility check',
  async (slug) => {
    const title = en[partTitle(slug)];
    const { container } = open(partPath(slug));

    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(document.title).toBe(`${title} – Area-Flow`);
    expect(currentLinks()).toEqual([title]);
    await expectAccessible(container, { page: true });
  },
);

test('a part opened from the sidebar takes its place in the page', async () => {
  open(DS_PATH);

  await userEvent.click(await screen.findByRole('link', { name: 'Surfaces' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Surfaces' })).toBeInTheDocument();
  expect(window.location.pathname).toBe(partPath('surfaces'));
});

test('each card is an article named by its heading', async () => {
  open(partPath('cards'));

  expect(await screen.findByRole('article', { name: 'Morning stand-up' })).toBeInTheDocument();
});

test('a surface is a plain rounded area by default, and a named region when it is a section', () => {
  render(() => (
    <>
      <Surface>Plain</Surface>
      <Surface as="section" tone="sunken" aria-label="Filters">
        Filters
      </Surface>
    </>
  ));

  const plain = screen.getByText('Plain');
  expect(plain.tagName).toBe('DIV');
  expect(plain).toHaveAttribute('data-tone', 'surface');
  expect(screen.getByRole('region', { name: 'Filters' })).toHaveAttribute('data-tone', 'sunken');
});

test('a button submits nothing unless asked, and a busy one keeps focus but ignores presses', async () => {
  const press = vi.fn();
  render(() => (
    <>
      <Button onClick={press}>Save</Button>
      <Button busy onClick={press}>
        Saving
      </Button>
    </>
  ));
  const [save, saving] = screen.getAllByRole('button') as [HTMLElement, HTMLElement];

  expect(save).toHaveAttribute('type', 'button');
  await userEvent.click(saving);
  expect(saving).toHaveFocus();
  expect(saving).toHaveAttribute('aria-disabled', 'true');
  expect(press).not.toHaveBeenCalled();

  await userEvent.click(save);
  expect(press).toHaveBeenCalledOnce();
});
