// The one error shape every endpoint answers with, and the handler that produces it.
import type { FastifyError, FastifyInstance } from 'fastify';
import { Type, type Static } from 'typebox';

/** Clients translate `code`, never `message`. */
export const ApiError = Type.Object(
  {
    code: Type.String({ description: 'Stable code, e.g. VALIDATION_FAILED' }),
    message: Type.String({ description: 'English, for developers' }),
    fields: Type.Optional(
      Type.Record(Type.String(), Type.String(), { description: 'Field path to the rule it broke' }),
    ),
  },
  { $id: 'ApiError', additionalProperties: false },
);
export type ApiError = Static<typeof ApiError>;

/** Use in route schemas: one `components.schemas.ApiError` instead of a copy per response. */
export const ApiErrorRef = Type.Unsafe<ApiError>({ $ref: 'ApiError#' });

/** Thrown by a handler; its status must be declared in the route schema. */
export class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly fields: Record<string, string> | undefined;

  constructor(statusCode: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
    this.fields = fields;
  }
}

/** Response schemas for the statuses a handler throws: `...errorResponses(404, 409)`. */
export function errorResponses(...statuses: number[]): Record<number, typeof ApiErrorRef> {
  return Object.fromEntries(statuses.map((status) => [status, ApiErrorRef]));
}

/** Call on the root instance before any route. */
export function installErrorHandling(app: FastifyInstance): void {
  app.addSchema(ApiError);
  app.setErrorHandler((error: FastifyError | HttpError, request, reply) => {
    let status: number;
    let body: ApiError;

    if (error instanceof HttpError) {
      const declared = request.routeOptions.schema?.response as Record<string, unknown> | undefined;
      if (declared?.[error.statusCode] === undefined) {
        // Undeclared status = OpenAPI drift: fail loudly
        request.log.error(
          { status: error.statusCode, code: error.code },
          'HttpError status not declared in the route schema',
        );
        status = 500;
        body = internal();
      } else {
        status = error.statusCode;
        body = {
          code: error.code,
          message: error.message,
          ...(error.fields && { fields: error.fields }),
        };
      }
    } else if (error.validation) {
      status = 400;
      body = {
        code: 'VALIDATION_FAILED',
        message: `Invalid ${error.validationContext ?? 'request'}`,
        fields: Object.fromEntries(
          error.validation.map((issue) => {
            const missing = (issue.params as { missingProperty?: string }).missingProperty;
            const path = [
              ...issue.instancePath.split('/').filter(Boolean),
              ...(missing ? [missing] : []),
            ];
            return [path.join('.') || (error.validationContext ?? 'request'), issue.keyword];
          }),
        ),
      };
    } else if (error.statusCode !== undefined && error.statusCode < 500) {
      // Fastify's own: bad JSON, wrong media type, body too large
      status = error.statusCode;
      body = { code: 'BAD_REQUEST', message: error.message };
    } else {
      request.log.error({ err: error }, 'unhandled error');
      status = 500;
      body = internal();
    }

    if (status === 401) void reply.header('www-authenticate', 'Bearer');
    return reply.code(status).send(body);
  });

  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send({
      code: 'NOT_FOUND',
      message: `No route ${request.method} ${request.url}`,
    } satisfies ApiError),
  );
}

/** Details go to the log only. */
function internal(): ApiError {
  return { code: 'INTERNAL', message: 'Internal server error' };
}
