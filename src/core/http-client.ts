import type { Clock } from './clock.ts';
import { ConnectionError } from './errors.ts';
import { toConnectionError } from './network.ts';
import { BackoffTimer } from './retry.ts';
import { type ErrorContext, isRetryableStatus, throwForStatus } from './status.ts';

export interface HttpRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  query?: URLSearchParams;
  errorContext?: ErrorContext;
  signal?: AbortSignal | undefined;
}

export interface HttpClientConfig {
  serverUrl: string;
  headers: Headers;
  maxRetries: number;
  minTimeout: number;
  fetch: typeof fetch;
  clock: Clock;
}

type AttemptResult = { status: number; content: string } | { error: ConnectionError };

function shouldRetry(result: AttemptResult): boolean {
  return 'error' in result ? result.error.shouldRetry : isRetryableStatus(result.status);
}

/**
 * A timer that aborts its signal when it runs out; `restart` gives it its full time again.
 * It bounds an attempt until the response headers arrive, and then each pause in the body.
 * Its signal also aborts, with the caller's reason, when the caller's signal does.
 */
class IdleTimeout {
  private readonly controller = new AbortController();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly onCallerAbort = () => this.controller.abort(this.callerSignal?.reason);

  constructor(
    private readonly ms: number,
    private readonly callerSignal: AbortSignal | undefined,
  ) {
    callerSignal?.addEventListener('abort', this.onCallerAbort, { once: true });
    this.restart();
  }

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  restart(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => this.controller.abort(new ConnectionError(`timeout of ${this.ms}ms exceeded`, true)),
      this.ms,
    );
  }

  clear(): void {
    clearTimeout(this.timer);
    this.callerSignal?.removeEventListener('abort', this.onCallerAbort);
  }
}

/** Reads the body as text, restarting the timeout whenever data arrives. */
async function readText(response: Response, timeout: IdleTimeout): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const aborted = new Promise<never>((_, reject) => {
    const onAbort = () => {
      reject(timeout.signal.reason);
      reader.cancel().catch(() => {});
    };
    if (timeout.signal.aborted) onAbort();
    else timeout.signal.addEventListener('abort', onAbort, { once: true });
  });
  const decoder = new TextDecoder();
  let text = '';
  for (;;) {
    const { done, value } = await Promise.race([reader.read(), aborted]);
    if (done) break;
    timeout.restart();
    text += decoder.decode(value, { stream: true });
  }
  // Cancelling the reader on timeout can end the stream before the race sees the rejection.
  if (timeout.signal.aborted) throw timeout.signal.reason;
  return text + decoder.decode();
}

export class HttpClient {
  constructor(private readonly config: HttpClientConfig) {}

  /**
   * Sends the request, retrying transient failures with exponential backoff, and returns the
   * body of a 2xx response; throws a DeepLError otherwise.
   */
  async request(request: HttpRequest): Promise<string> {
    request.signal?.throwIfAborted();
    const backoff = new BackoffTimer(this.config.clock);
    let result: AttemptResult;
    for (;;) {
      const timeoutMs = Math.max(this.config.minTimeout, backoff.timeUntilDeadline());
      result = await this.attempt(request, timeoutMs);
      if (!shouldRetry(result) || backoff.numRetries >= this.config.maxRetries) break;
      await backoff.sleepUntilDeadline(request.signal);
    }
    if ('error' in result) throw result.error;
    throwForStatus(result.status, result.content, request.errorContext ?? 'default');
    return result.content;
  }

  private async attempt(request: HttpRequest, timeoutMs: number): Promise<AttemptResult> {
    // Appended rather than resolved, which keeps a path prefix of the server URL.
    const url = new URL(this.config.serverUrl);
    url.pathname = url.pathname.replace(/\/+$/, '') + request.path;
    if (request.query) url.search = request.query.toString();
    const timeout = new IdleTimeout(timeoutMs, request.signal);
    try {
      const response = await this.config.fetch(url, {
        method: request.method,
        headers: this.config.headers,
        redirect: 'manual',
        signal: timeout.signal,
      });
      timeout.restart();
      return { status: response.status, content: await readText(response, timeout) };
    } catch (error) {
      // Caller cancellation is never wrapped or retried.
      if (request.signal?.aborted) throw request.signal.reason;
      if (timeout.signal.aborted && timeout.signal.reason instanceof ConnectionError) {
        return { error: timeout.signal.reason };
      }
      return { error: toConnectionError(error) };
    } finally {
      timeout.clear();
    }
  }
}
