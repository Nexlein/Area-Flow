// The one error every server call fails with, so screens handle a refused request, a validation error and a lost network alike.
import type { components } from './schema.d.ts';

/** The server's error shape, from its OpenAPI: `code` is stable and translated by the client, `message` is for developers. */
export type ApiError = components['schemas']['ApiError'];

/** Codes the client has a text for (`error.<code>` in the dictionaries); any other server code shows the unknown text. */
export const KNOWN_CODES = [
  'UNAUTHENTICATED',
  'VALIDATION_FAILED',
  'NETWORK',
  'WORKFLOW_NOT_FOUND',
  'RUN_NOT_FOUND',
  'RATE_LIMITED',
] as const;
export type KnownCode = (typeof KNOWN_CODES)[number];

export class ApiRequestError extends Error {
  /** 0 when the server was never reached. */
  readonly status: number;
  readonly code: string;
  /** Field path to the rule it broke, for the form to show next to each field. */
  readonly fields: Readonly<Record<string, string>>;

  constructor(status: number, error: Pick<ApiError, 'code' | 'message' | 'fields'>) {
    super(error.message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = error.code;
    this.fields = error.fields ?? {};
  }
}

export function isKnownCode(code: string): code is KnownCode {
  return (KNOWN_CODES as readonly string[]).includes(code);
}

/** What every failure becomes: a server error keeps its code; anything else (network down, odd answer) is NETWORK. */
export function toRequestError(failure: unknown): ApiRequestError {
  if (failure instanceof ApiRequestError) return failure;
  return new ApiRequestError(0, { code: 'NETWORK', message: 'The server could not be reached' });
}
