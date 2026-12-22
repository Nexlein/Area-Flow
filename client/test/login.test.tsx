// Tests of the login page: logging in, the server's refusals worded for the user, the password shown on demand, and the slides beside the form.
import { render, screen, waitFor, within } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { session } from '../src/shared/session/session.ts';
import { App } from '../src/web/App.tsx';
import { expectAccessible } from './support/axe.ts';
import { about } from './support/builderAbout.ts';
import { json, stubServer } from './support/server.ts';

const EMAIL = 'ada@example.com';
const PASSWORD = 'correct horse battery';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function open(path: string): HTMLElement {
  window.history.replaceState({}, '', path);
  return render(() => <App />).container;
}

const path = (request: Request): string => new URL(request.url).pathname;

async function fill(label: string, text: string): Promise<void> {
  // Exact: "Password" would also find the "Show Password" button
  await userEvent.type(screen.getByLabelText(label), text);
}

/** The slide on show: the one not hidden from screen readers. */
function currentSlide(): string | null | undefined {
  return document.querySelector('aside [data-current]')?.textContent;
}

test('logging in starts the session and opens the workflows', async () => {
  const server = stubServer((request) =>
    path(request) === '/api/auth/login'
      ? json(200, { token: 'session-token', expiresAt: '2026-12-21T00:00:00.000Z' })
      : path(request) === '/api/workflows'
        ? json(200, [])
        : json(200, about),
  );
  const container = open('/login');
  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  expect(document.title).toBe('Log in · Area-Flow');
  await expectAccessible(container, { page: true });

  await fill('Email address', EMAIL);
  await fill('Password', PASSWORD);
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Your workflows' }),
  ).toBeInTheDocument();
  expect(window.location.pathname).toBe('/workflows');
  expect(session.token()).toBe('session-token');
  expect(await server.mock.calls[0]![0].json()).toEqual({ email: EMAIL, password: PASSWORD });
});

test('a wrong password is shown above the form, naming neither field, and no session starts', async () => {
  stubServer(() => json(401, { code: 'INVALID_CREDENTIALS', message: 'Wrong email or password' }));
  const container = open('/login');

  await fill('Email address', EMAIL);
  await fill('Password', 'not the password');
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

  const message = await screen.findByText(
    'The email address or password is wrong. Check both and try again.',
  );
  // Focus moves to the summary, so a screen reader reads it at once
  expect(document.activeElement).toContainElement(message);
  expect(screen.getByLabelText('Password')).not.toHaveAttribute('aria-invalid', 'true');
  expect(session.isLoggedIn()).toBe(false);
  expect(window.location.pathname).toBe('/login');
  await expectAccessible(container, { page: true });
});

test('an unconfirmed account is told to open the emailed link', async () => {
  stubServer(() => json(403, { code: 'EMAIL_NOT_CONFIRMED', message: 'confirm first' }));
  open('/login');

  await fill('Email address', EMAIL);
  await fill('Password', PASSWORD);
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

  expect(await screen.findByText(/Confirm your email address first/)).toBeInTheDocument();
});

test('an email the server finds malformed is shown on its field, which takes focus', async () => {
  stubServer(() =>
    json(400, { code: 'VALIDATION_FAILED', message: 'bad', fields: { email: 'format' } }),
  );
  open('/login');

  await fill('Email address', 'ada');
  await fill('Password', PASSWORD);
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

  const email = screen.getByLabelText('Email address');
  await waitFor(() => expect(email).toHaveAccessibleDescription(/name@example.com/));
  expect(email).toHaveAttribute('aria-invalid', 'true');
  expect(document.activeElement).toBe(email);
});

test('the password can be shown to check it, then hidden again', async () => {
  stubServer(() => json(200, about));
  open('/login');

  const password = screen.getByLabelText('Password');
  expect(password).toHaveAttribute('type', 'password');
  await userEvent.click(screen.getByRole('button', { name: 'Show Password' }));
  expect(password).toHaveAttribute('type', 'text');
  await userEvent.click(screen.getByRole('button', { name: 'Hide Password' }));
  expect(password).toHaveAttribute('type', 'password');
});

test('Google and GitHub are offered but switched off, saying why, and the panel leads back to the website', () => {
  stubServer(() => json(200, about));
  open('/login');

  for (const name of ['Google', 'GitHub']) {
    const button = screen.getByRole('button', { name });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription('Signing in with Google or GitHub is coming soon.');
  }
  const slides = screen.getByRole('complementary', { name: 'What Area-Flow can do' });
  expect(within(slides).getByRole('link', { name: 'Back to website' })).toHaveAttribute(
    'href',
    '/',
  );
});

test('someone already logged in who opens login is sent to their workflows', async () => {
  stubServer(() => json(200, []));
  session.start('session-token');

  open('/login');
  await waitFor(() => expect(window.location.pathname).toBe('/workflows'));
});

test('the slides turn by themselves, and stop on the one someone picks', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  stubServer(() => json(200, about));
  open('/login');

  const slides = screen.getByRole('complementary', { name: 'What Area-Flow can do' });
  expect(currentSlide()).toBe('When someone opens an issue, tell your team on Discord');
  // Only the slide on show is read: the others are hidden from screen readers
  expect(slides.querySelectorAll('[aria-hidden="true"] p')).toHaveLength(2);

  await vi.advanceTimersByTimeAsync(6000);
  expect(currentSlide()).toBe('Every hour, post a reminder in your Discord channel');

  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
  await user.click(screen.getByRole('button', { name: 'Example 3 of 3' }));
  expect(screen.getByRole('button', { name: 'Example 3 of 3' })).toHaveAttribute(
    'aria-current',
    'true',
  );
  // Leaving the slides does not start them again: what someone picked stays
  await user.tab();
  await vi.advanceTimersByTimeAsync(20000);
  expect(currentSlide()).toBe('When an issue opens, thank its author with a comment');
});

test('a pointer resting on the slides does not hold them, and they loop back to the first', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  stubServer(() => json(200, about));
  open('/login');

  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
  await user.hover(screen.getByRole('complementary', { name: 'What Area-Flow can do' }));
  await vi.advanceTimersByTimeAsync(3 * 6000);
  expect(currentSlide()).toBe('When someone opens an issue, tell your team on Discord');
});

test('under "reduce motion" the slides still turn: only their fade is stilled, by base.css', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
  stubServer(() => json(200, about));
  open('/login');

  await vi.advanceTimersByTimeAsync(6000);
  expect(currentSlide()).toBe('Every hour, post a reminder in your Discord channel');
});

test('keyboard focus on the slides holds them while it stays there', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  stubServer(() => json(200, about));
  open('/login');

  screen.getByRole('link', { name: 'Back to website' }).focus();
  await vi.advanceTimersByTimeAsync(20000);
  expect(currentSlide()).toBe('When someone opens an issue, tell your team on Discord');
});
