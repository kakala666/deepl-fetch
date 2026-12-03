import { ConnectionError } from './errors.ts';

/**
 * Error codes of transient network failures that repeating the request may get past. Runtimes
 * report them differently: Bun on the fetch error itself (`error.code`), Node on its cause
 * (`error.cause.code`).
 */
const RETRYABLE_CODES = new Set([
  'ETIMEDOUT',
  'ECONNABORTED',
  'ECONNRESET',
  'EPIPE',
  'EAI_AGAIN',
  'ENOTFOUND',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENETDOWN',
]);

/**
 * Error codes of failures before the request was sent: DNS failures, refused connections and
 * unreachable hosts or networks. The server cannot have processed such a request.
 */
const UNSENT_CODES = new Set([
  'EAI_AGAIN',
  'ENOTFOUND',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENETDOWN',
]);

/** True if fetch failed with an error that shows the request was never sent. */
export function isUnsentRequestError(error: unknown): boolean {
  const code = errorCode(error);
  return code !== undefined && UNSENT_CODES.has(code);
}

function errorCode(error: unknown): string | undefined {
  const own = (error as { code?: unknown } | null)?.code;
  if (typeof own === 'string') return own;
  const cause = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
  return typeof cause === 'string' ? cause : undefined;
}

/**
 * Wraps an error thrown by fetch in a ConnectionError. It is retryable if its code is a known
 * transient failure. A network error without a code, as some runtimes throw, is retryable too:
 * fetch only rejects with a TypeError for network failures, and failures that retrying cannot
 * fix, such as an invalid certificate, carry a code on the runtimes that report one.
 */
export function toConnectionError(error: unknown): ConnectionError {
  const code = errorCode(error);
  const shouldRetry = code !== undefined ? RETRYABLE_CODES.has(code) : error instanceof TypeError;
  const message = error instanceof Error ? error.message : String(error);
  return new ConnectionError(
    `Connection failure: ${message}`,
    shouldRetry,
    error instanceof Error ? error : undefined,
  );
}
