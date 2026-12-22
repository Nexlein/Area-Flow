// Tests of the registration page: "check your inbox" on success, the server's refusals on their field or above the form, and its texts against the server's limits.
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
import { about } from './support/builderAbout.ts';
import { json, stubServer } from './support/server.ts';

const EMAIL = 'ada@example.com';
const PASSWORD = 'correct horse battery';

function open(path: string): HTMLElement {
  window.history.replaceState({}, '', path);
  return render(() => <App />).container;
}

const path = (request: Request): string => new URL(request.url).pathname;

async function fill(label: string, text: string): Promise<void> {
  // Exact: "Password" would also find the "Show Password" button
  await userEvent.type(screen.getByLabelText(label), text);
}

test('registering shows "check your inbox", worded the same whether or not the email was taken', async () => {
  const server = stubServer(() => new Response(null, { status: 202 }));
  const container = open('/register');
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Create your account' }),
  ).toBeInTheDocument();
  await expectAccessible(container, { page: true });

  await fill('Email address', EMAIL);
  await fill('Password', PASSWORD);
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

  const heading = await screen.findByRole('heading', { level: 1, name: 'Check your inbox' });
  expect(screen.getByText(/If ada@example.com is not confirmed yet/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Create account' })).not.toBeInTheDocument();
  // The pressed button is gone: focus moves to the result, not to the page
  expect(heading).toHaveFocus();
  expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
  const request = server.mock.calls[0]![0];
  expect(path(request)).toBe('/api/auth/register');
  expect(await request.json()).toEqual({ email: EMAIL, password: PASSWORD });
  await expectAccessible(container, { page: true });
});

test('a password the server refuses is shown on the password field, which takes focus', async () => {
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

  const password = screen.getByLabelText('Password');
  await waitFor(() => expect(password).toHaveAccessibleDescription(/at least 8 characters/));
  expect(password).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByLabelText('Email address')).not.toHaveAttribute('aria-invalid', 'true');
  // The refused field takes focus, so a screen reader reads its error first, and no box repeats it
  expect(password).toHaveFocus();
  expect(
    screen.queryByRole('group', { name: 'Fix the following to continue' }),
  ).not.toBeInTheDocument();
  await expectAccessible(container, { page: true });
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

test('an email address over the server limit gets its own text', async () => {
  stubServer(() =>
    json(400, { code: 'VALIDATION_FAILED', message: 'bad', fields: { email: 'maxLength' } }),
  );
  open('/register');

  await fill('Email address', `${'a'.repeat(250)}@example.com`);
  await fill('Password', PASSWORD);
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

  await waitFor(() =>
    expect(screen.getByLabelText('Email address')).toHaveAccessibleDescription(
      /at most 254 characters/,
    ),
  );
});

test('login and register link to each other', async () => {
  stubServer(() => json(200, about));
  open('/login');

  await userEvent.click(screen.getByRole('link', { name: 'Create an account' }));
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Create your account' }),
  ).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: 'Log in' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
});

test('someone already logged in who opens register is sent to their workflows', async () => {
  stubServer(() => json(200, []));
  session.start('session-token');

  open('/register');
  await waitFor(() => expect(window.location.pathname).toBe('/workflows'));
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
