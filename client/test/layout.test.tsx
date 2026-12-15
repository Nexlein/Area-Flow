// Tests of the page layouts: each one has the landmarks of a page, a skip link that works, a keyboard order, and passes the accessibility check in both languages.
import { render, screen, waitFor, within } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { session } from '../src/shared/session/session.ts';
import { App } from '../src/web/App.tsx';
import { expectAccessible } from './support/axe.ts';

const LAYOUTS = [
  { path: '/layout/centered', title: 'Centred form', french: 'Formulaire centré' },
  { path: '/layout/list', title: 'List', french: 'Liste' },
  { path: '/layout/sidebar', title: 'Sidebar', french: 'Barre latérale' },
] as const;

function openLoggedIn(path: string) {
  session.start('token');
  window.history.replaceState({}, '', path);
  return render(() => <App />);
}

test.each(LAYOUTS)(
  '$path has one banner, one main with its title, and one footer',
  async (layout) => {
    openLoggedIn(layout.path);

    expect(
      await screen.findByRole('heading', { level: 1, name: layout.title }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('banner')).toHaveLength(1);
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1);
    expect(screen.getByRole('main')).toContainElement(
      screen.getByRole('heading', { level: 1, name: layout.title }),
    );
    expect(document.title).toBe(`${layout.title} – Area-Flow`);
  },
);

test.each(LAYOUTS)(
  '$path: the skip link is the first stop and moves focus to the main landmark',
  async (layout) => {
    openLoggedIn(layout.path);
    await screen.findByRole('main');

    await userEvent.tab();
    expect(screen.getByRole('link', { name: 'Skip to the content' })).toHaveFocus();

    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('main')).toHaveFocus();
  },
);

test.each(LAYOUTS)(
  '$path passes the page-level accessibility check, in English and in French',
  async (layout) => {
    const { container } = openLoggedIn(layout.path);
    await screen.findByRole('heading', { level: 1, name: layout.title });
    await expectAccessible(container, { page: true });

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'fr');

    expect(
      await screen.findByRole('heading', { level: 1, name: layout.french }),
    ).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toHaveTextContent('un projet AREA d’Epitech');
    await expectAccessible(container, { page: true });
  },
);

test('the centred layout puts its form in a card around the main landmark', async () => {
  openLoggedIn('/layout/centered');

  const main = await screen.findByRole('main');

  expect(within(main).getByLabelText(/Email address/)).toBeInTheDocument();
  expect(within(main).getByLabelText(/Password/)).toBeInTheDocument();
  expect(within(main).getByRole('button', { name: 'Continue' })).toBeInTheDocument();
});

test('the list layout shows the main action on the title row and the search above the list', async () => {
  openLoggedIn('/layout/list');

  const main = await screen.findByRole('main');
  const title = within(main).getByRole('heading', { level: 1 });
  const action = within(main).getByRole('button', { name: 'New workflow' });
  const search = within(main).getByRole('searchbox', { name: 'Search workflows' });
  const rows = within(main).getAllByRole('listitem');

  // Same row as the title: both are children of the page's header
  expect(action.parentElement).toBe(title.parentElement);
  expect(search.compareDocumentPosition(rows[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(rows).toHaveLength(3);
});

test('the sidebar layout has a named navigation before the content, with the open page marked', async () => {
  openLoggedIn('/layout/sidebar');

  const nav = await screen.findByRole('navigation', { name: 'Sections' });
  const main = screen.getByRole('main');

  // Before the content in the markup: the keyboard reaches it first, and it wraps above the content on a narrow screen
  expect(nav.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(nav).getByRole('link', { name: 'Layouts' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(within(nav).getByRole('link', { name: 'Account' })).not.toHaveAttribute('aria-current');
  expect(within(nav).getAllByRole('link')).toHaveLength(3);
});

test('the keyboard goes through the banner, then the navigation, then the content', async () => {
  openLoggedIn('/layout/sidebar');
  await screen.findByRole('main');

  const seen: string[] = [];
  for (let step = 0; step < 8; step++) {
    await userEvent.tab();
    const active = document.activeElement;
    seen.push(
      active?.textContent?.trim() || active?.getAttribute('aria-label') || active?.tagName || '',
    );
  }

  const position = (text: string) => seen.findIndex((entry) => entry.startsWith(text));
  expect(seen[0]).toBe('Skip to the content');
  expect(position('Area-Flow')).toBeGreaterThan(0);
  expect(position('Log out')).toBeGreaterThan(position('Area-Flow'));
  expect(position('Account')).toBeGreaterThan(position('Log out'));
  expect(position('Components')).toBeGreaterThan(position('Account'));
});

test('the layout gallery previews each layout in a titled frame and links to it in full', async () => {
  const { container } = openLoggedIn('/layout');

  expect(await screen.findByRole('heading', { level: 1, name: 'Layouts' })).toBeInTheDocument();
  for (const layout of LAYOUTS) {
    const frame = screen.getByTitle(`Preview of the ${layout.title} layout`);
    expect(frame).toHaveAttribute('src', layout.path);
  }
  const links = screen.getAllByRole('link', { name: 'Open this layout in a full page' });
  expect(links.map((link) => link.getAttribute('href'))).toEqual(
    LAYOUTS.map((layout) => layout.path),
  );
  await expectAccessible(container, { page: true, exclude: ['iframe'] });
});

test('the layout gallery follows a language switch, frame titles included', async () => {
  openLoggedIn('/layout');
  await screen.findByRole('heading', { level: 1, name: 'Layouts' });

  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'fr');

  await waitFor(() =>
    expect(screen.getByTitle('Aperçu de la mise en page Formulaire centré')).toBeInTheDocument(),
  );
  expect(screen.getByRole('heading', { level: 1, name: 'Mises en page' })).toBeInTheDocument();
});

test('a logged-out visitor sees the banner without a logout button', async () => {
  window.history.replaceState({}, '', '/login');
  render(() => <App />);

  const banner = await screen.findByRole('banner');

  expect(within(banner).getByRole('link', { name: 'Area-Flow' })).toBeInTheDocument();
  expect(within(banner).queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
});
