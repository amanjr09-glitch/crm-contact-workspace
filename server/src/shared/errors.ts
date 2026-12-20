import type { ZodError } from 'zod';

/**
 * An error the client is meant to see. Anything else that is thrown becomes a generic 500.
 * Every error response has the same shape: { error: { code, message, details } }.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError(404, 'NOT_FOUND', `${what} not found.`);

/** Postgres error code for a UNIQUE constraint violation. */
export function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}

/**
 * Turns a failed validation into { field: message }, for example
 * { email: "Enter a valid email address" }, so the UI can mark each input.
 * A problem that belongs to no field (such as an unknown field) is filed under "_".
 */
export function fieldErrors(error: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    fields[key] ??= issue.message;
  }
  return fields;
}
