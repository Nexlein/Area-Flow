// Tests of toFormErrors: each rule the server reports goes to its field, a screen's own code above the form, the rest worded by its code.
import { expect, test } from 'vitest';
import { ApiRequestError } from '../src/shared/api/errors.ts';
import { toFormErrors, type FormErrorTexts } from '../src/shared/api/formErrors.ts';
import { en } from '../src/shared/i18n/en.ts';

// Returns the key, so each test reads which text was chosen
const t = ((key: string) => key) as Parameters<typeof toFormErrors>[1];

const TEXTS: FormErrorTexts = {
  codes: { INVALID_CREDENTIALS: 'login.INVALID_CREDENTIALS' },
  fields: { email: { format: 'account.emailInvalid' } },
  fieldFallback: 'account.fieldInvalid',
};

const failure = (status: number, code: string, fields?: Record<string, string>) =>
  new ApiRequestError(status, { code, message: 'for developers', ...(fields && { fields }) });

test('no failure, no error', () => {
  expect(toFormErrors(undefined, t, TEXTS)).toEqual([]);
});

test('a rule the screen words goes to its field with that text', () => {
  expect(toFormErrors(failure(400, 'VALIDATION_FAILED', { email: 'format' }), t, TEXTS)).toEqual([
    { field: 'email', message: 'account.emailInvalid' },
  ]);
});

test('a rule the screen does not word goes to its field with the fallback', () => {
  expect(toFormErrors(failure(400, 'VALIDATION_FAILED', { email: 'maxLength' }), t, TEXTS)).toEqual(
    [{ field: 'email', message: 'account.fieldInvalid' }],
  );
});

test('a validation failure on no field the screen knows is worded by its code, above the form', () => {
  expect(toFormErrors(failure(400, 'VALIDATION_FAILED', { token: 'maxLength' }), t, TEXTS)).toEqual(
    [{ message: 'error.VALIDATION_FAILED' }],
  );
});

test("a screen's own code gets its own text", () => {
  expect(toFormErrors(failure(401, 'INVALID_CREDENTIALS'), t, TEXTS)).toEqual([
    { message: 'login.INVALID_CREDENTIALS' },
  ]);
});

test('a refusal for too many attempts gets the shared text that says to wait', () => {
  expect(toFormErrors(failure(429, 'RATE_LIMITED'), t, TEXTS)).toEqual([
    { message: 'error.RATE_LIMITED' },
  ]);
});

test('an unknown code, or a lost network, gets a shared text; the developer message never shows', () => {
  expect(toFormErrors(failure(500, 'SOMETHING_NEW'), t, TEXTS)).toEqual([
    { message: 'error.UNKNOWN' },
  ]);
  expect(toFormErrors(new TypeError('Failed to fetch'), t, TEXTS)).toEqual([
    { message: 'error.NETWORK' },
  ]);
  expect(JSON.stringify(toFormErrors(failure(500, 'SOMETHING_NEW'), t, TEXTS))).not.toContain(
    'for developers',
  );
});

test('every text it can choose exists', () => {
  for (const key of ['error.VALIDATION_FAILED', 'error.UNKNOWN', 'error.NETWORK']) {
    expect(en).toHaveProperty([key]);
  }
});
