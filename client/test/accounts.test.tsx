// Tests of the account screens: register, confirm, log in and log out, on their success and failure paths, in both languages.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, waitFor } from '@solidjs/testing-library';
import { userEvent } from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { en } from '../src/shared/i18n/en.ts';
import { fr } from '../src/shared/i18n/fr.ts';
import { session } from '../src/shared/session/session.ts';
import { App } from '../src/web/App.tsx';
import { expectAccessible } from './support/axe.ts';
import { json, stubServer } from './support/server.ts';

const EMAIL = 'ada@example.com';
const PASSWORD = 'correct horse battery';
const ME = { id: 'user-42', email: EMAIL };

function open(path: string): HTMLElement {
  window.history.replaceState({}, '', path);
  return render(() => <App />).container;
}

const path = (request: Request): string => new URL(request.url).pathname;

/** Focus is on the message: not fallen to the page, which would also "contain" it. */
function expectFocusOn(message: HTMLElement): void {
  expect(document.activeElement).not.toBe(document.body);
  expect(document.activeElement).toContainElement(message);
}

async function fill(label: string, text: string): Promise<void> {
  await userEvent.type(screen.getByLabelText(label, { exact: false }), text);
}

test('registering shows "check your inbox", worded the same whether or not the email was taken', async () => {
  const server = stubServer(() => new Response(null, { status: 202 }));
  const container = open('/register');
  await expectAccessible(container, { page: true });

  await fill('Email address', EMAIL);
  await fill('Password', PASSWORD);
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

  expect(await screen.findByText('Check your inbox')).toBeInTheDocument();
  expect(screen.getByText(/If ada@example.com is not confirmed yet/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Create account' })).not.toBeInTheDocument();
  // The pressed button is gone: focus moves to the message, not to the page
  expectFocusOn(screen.getByText('Check your inbox'));
  const request = server.mock.calls[0]![0];
  expect(path(request)).toBe('/api/auth/register');
  expect(await request.json()).toEqual({ email: EMAIL, password: PASSWORD });
  await expectAccessible(container, { page: true });
});

test('a password the server refuses is shown on the password field, and follows a language switch', async () => {
  stubServer(() =>
    json(400, {
      code: 'VALIDATION_FAILED',
      message: 'Invalid body',
      fields: { password: 'minLength' },
    }),
  );
  const container = open('/register');

  await fill('Email address', EMAIL);
  await fill('Password', 'short');
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

  const password = screen.getByLabelText('Password', { exact: false });
  await waitFor(() => expect(password).toHaveAccessibleDescription(/at least 8 characters/));
  expect(password).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByLabelText('Email address', { exact: false })).not.toHaveAttribute(
    'aria-invalid',
    'true',
  );
  // The refused field takes focus, so a screen reader reads its error first, and no box repeats it
  expect(password).toHaveFocus();
  expect(
    screen.queryByRole('group', { name: 'Fix the following to continue' }),
  ).not.toBeInTheDocument();
  await expectAccessible(container, { page: true });

  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'fr');
  await waitFor(() =>
    expect(screen.getByLabelText('Mot de passe', { exact: false })).toHaveAccessibleDescription(
      /Utilisez au moins 8 caractères/,
    ),
  );
});

test('a mail server that is down is shown above the form', async () => {
  stubServer(() => json(503, { code: 'MAIL_UNAVAILABLE', message: 'not sent' }));
  open('/register');

  await fill('Email address', EMAIL);
  await fill('Password', PASSWORD);
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

  expect(
    await screen.findByText(
      'We could not send the confirmation email. Try again in a few minutes.',
    ),
  ).toBeInTheDocument();
  // The developer message never reaches the user
  expect(screen.queryByText('not sent')).not.toBeInTheDocument();
});

test('the confirmation link confirms only on a press, then leads to login', async () => {
  const server = stubServer(() => new Response(null, { status: 204 }));
  const container = open('/confirm?token=link-token');

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Confirm your email' }),
  ).toBeInTheDocument();
  // Opening the page spends nothing: a mail scanner opening the link leaves it usable
  expect(server).not.toHaveBeenCalled();
  await expectAccessible(container, { page: true });

  await userEvent.click(screen.getByRole('button', { name: 'Confirm my email' }));

  expect(await screen.findByText('Email confirmed')).toBeInTheDocument();
  expectFocusOn(screen.getByText('Email confirmed'));
  const request = server.mock.calls[0]![0];
  expect(path(request)).toBe('/api/auth/confirm');
  expect(await request.json()).toEqual({ token: 'link-token' });
  await userEvent.click(screen.getByRole('link', { name: 'Log in' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
});

test('a used or expired link says so and offers to register again', async () => {
  stubServer(() => json(410, { code: 'CONFIRMATION_INVALID', message: 'gone' }));
  const container = open('/confirm?token=old-token');

  await userEvent.click(await screen.findByRole('button', { name: 'Confirm my email' }));

  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('This link no longer works');
  expectFocusOn(alert);
  expect(screen.getByRole('link', { name: 'Register again' })).toHaveAttribute('href', '/register');
  // Someone back on a link they already used is confirmed: registering again would send them no mail
  expect(screen.getByText(/Already confirmed\?/)).toContainElement(
    screen.getByRole('link', { name: 'Log in' }),
  );
  expect(screen.queryByRole('button', { name: 'Confirm my email' })).not.toBeInTheDocument();
  // The used token leaves the URL, so Back or a reload does not offer it again
  await waitFor(() => expect(window.location.search).toBe(''));
  expect(window.location.pathname).toBe('/confirm');
  await expectAccessible(container, { page: true });
});

test('a malformed link (too long, or its token given twice) is dead too, not a retry loop', async () => {
  const server = stubServer(() =>
    json(400, { code: 'VALIDATION_FAILED', message: 'bad', fields: { token: 'maxLength' } }),
  );
  open(`/confirm?token=${'x'.repeat(200)}`);

  await userEvent.click(await screen.findByRole('button', { name: 'Confirm my email' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('This link no longer works');
  expect(screen.queryByRole('button', { name: 'Confirm my email' })).not.toBeInTheDocument();
  expect(server).toHaveBeenCalledOnce();

  server.mockClear();
  open('/confirm?token=a&token=b');
  expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
  expect(server).not.toHaveBeenCalled();
});

test('a link without a token is dead from the start, with no call', async () => {
  const server = stubServer(() => new Response(null, { status: 204 }));
  open('/confirm');

  expect(await screen.findByRole('alert')).toHaveTextContent('This link no longer works');
  expect(server).not.toHaveBeenCalled();
});

test('a lost network keeps the link on screen, so it can be tried again', async () => {
  stubServer(() => Promise.reject(new TypeError('Failed to fetch')));
  open('/confirm?token=link-token');

  await userEvent.click(await screen.findByRole('button', { name: 'Confirm my email' }));

  expect(await screen.findByText(/The server cannot be reached/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Confirm my email' })).toBeInTheDocument();
});

test('logging in starts the session and opens the home screen', async () => {
  const server = stubServer((request) =>
    path(request) === '/api/auth/login'
      ? json(200, { token: 'session-token', expiresAt: '2026-12-21T00:00:00.000Z' })
      : json(200, ME),
  );
  const container = open('/login');
  await expectAccessible(container, { page: true });

  await fill('Email address', EMAIL);
  await fill('Password', PASSWORD);
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

  expect(await screen.findByText(`Signed in as ${EMAIL}`)).toBeInTheDocument();
  expect(session.token()).toBe('session-token');
  expect(await server.mock.calls[0]![0].json()).toEqual({ email: EMAIL, password: PASSWORD });
  // The home screen's call carries the new session
  expect(server.mock.calls[1]![0].headers.get('Authorization')).toBe('Bearer session-token');
});

test('a wrong password is shown above the form, naming neither field, and no session starts', async () => {
  stubServer(() => json(401, { code: 'INVALID_CREDENTIALS', message: 'Wrong email or password' }));
  const container = open('/login');

  await fill('Email address', EMAIL);
  await fill('Password', 'not the password');
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

  expect(
    await screen.findByText('The email address or password is wrong. Check both and try again.'),
  ).toBeInTheDocument();
  expect(screen.getByLabelText('Password', { exact: false })).not.toHaveAttribute(
    'aria-invalid',
    'true',
  );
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

test('login and register link to each other', async () => {
  stubServer(() => json(200, ME));
  open('/login');

  await userEvent.click(screen.getByRole('link', { name: 'Create an account' }));
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Create your account' }),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: 'Log in' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
});

test('logging out revokes the session on the server, then returns to login', async () => {
  const server = stubServer((request) =>
    path(request) === '/api/auth/logout' ? new Response(null, { status: 204 }) : json(200, ME),
  );
  session.start('session-token');
  open('/');
  await screen.findByText(`Signed in as ${EMAIL}`);

  await userEvent.click(screen.getByRole('button', { name: 'Log out' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  const logout = server.mock.calls
    .map(([request]) => request)
    .find((r) => path(r) === '/api/auth/logout');
  expect(logout?.method).toBe('POST');
  expect(logout?.headers.get('Authorization')).toBe('Bearer session-token');
  expect(session.isLoggedIn()).toBe(false);
});

test('logging out still works when the server cannot be reached', async () => {
  stubServer((request) =>
    path(request) === '/api/auth/logout' ? Promise.reject(new TypeError('offline')) : json(200, ME),
  );
  session.start('session-token');
  open('/');
  await screen.findByText(`Signed in as ${EMAIL}`);

  await userEvent.click(screen.getByRole('button', { name: 'Log out' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  expect(session.isLoggedIn()).toBe(false);
});

test('someone logged in who opens login or register is sent home', async () => {
  stubServer(() => json(200, ME));
  session.start('session-token');

  open('/login');
  expect(await screen.findByText(`Signed in as ${EMAIL}`)).toBeInTheDocument();
  expect(window.location.pathname).toBe('/');
});

test('register, opened while logged in, sends home too', async () => {
  stubServer(() => json(200, ME));
  session.start('session-token');

  open('/register');
  expect(await screen.findByText(`Signed in as ${EMAIL}`)).toBeInTheDocument();
  expect(window.location.pathname).toBe('/');
});

test('logging out does not wait for a server that never answers', async () => {
  const server = stubServer((request) =>
    path(request) === '/api/auth/logout' ? new Promise<Response>(() => undefined) : json(200, ME),
  );
  session.start('session-token');
  open('/');
  await screen.findByText(`Signed in as ${EMAIL}`);

  await userEvent.click(screen.getByRole('button', { name: 'Log out' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  expect(session.isLoggedIn()).toBe(false);
  // The revocation still went, with the token the device has just forgotten
  const logout = server.mock.calls
    .map(([request]) => request)
    .find((r) => path(r) === '/api/auth/logout');
  expect(logout?.headers.get('Authorization')).toBe('Bearer session-token');
});

test('an email address over the server limit gets its own text', async () => {
  stubServer(() =>
    json(400, { code: 'VALIDATION_FAILED', message: 'bad', fields: { email: 'maxLength' } }),
  );
  open('/register');

  await fill('Email address', `${'a'.repeat(250)}@example.com`);
  await fill('Password', PASSWORD);
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

  await waitFor(() =>
    expect(screen.getByLabelText('Email address', { exact: false })).toHaveAccessibleDescription(
      /at most 254 characters/,
    ),
  );
});

test("the limits the texts give are the server's, in both languages", () => {
  // The client words the server's rules without owning them: if a limit changes in server/openapi.json, this fails
  const openapi = JSON.parse(
    readFileSync(join(import.meta.dirname, '../../server/openapi.json'), 'utf8'),
  ) as {
    paths: Record<
      string,
      {
        post: {
          requestBody: {
            content: Record<
              string,
              {
                schema: {
                  properties: Record<string, { minLength?: number; maxLength?: number }>;
                };
              }
            >;
          };
        };
      }
    >;
  };
  const { email, password } =
    openapi.paths['/auth/register']!.post.requestBody.content['application/json']!.schema
      .properties;
  for (const texts of [en, fr]) {
    expect(texts['register.passwordHint']).toContain(String(password!.minLength));
    expect(texts['register.passwordHint']).toContain(String(password!.maxLength));
    expect(texts['register.passwordTooShort']).toContain(String(password!.minLength));
    expect(texts['register.passwordTooLong']).toContain(String(password!.maxLength));
    expect(texts['account.emailTooLong']).toContain(String(email!.maxLength));
  }
});
