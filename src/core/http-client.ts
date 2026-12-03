import type { ConnectionError } from './errors.ts';
import { toConnectionError } from './network.ts';
import { BackoffTimer } from './retry.ts';
import { type ErrorContext, isRetryableStatus, throwForStatus } from './status.ts';

export interface HttpRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  errorContext?: ErrorContext;
}

export interface HttpClientConfig {
  serverUrl: string;
  headers: Headers;
  maxRetries: number;
  fetch: typeof fetch;
}

type AttemptResult = { status: number; content: string } | { error: ConnectionError };

function shouldRetry(result: AttemptResult): boolean {
  return 'error' in result ? result.error.shouldRetry : isRetryableStatus(result.status);
}

export class HttpClient {
  constructor(private readonly config: HttpClientConfig) {}

  /**
   * Sends the request, retrying transient failures with exponential backoff, and returns the
   * body of a 2xx response; throws a DeepLError otherwise.
   */
  async request(request: HttpRequest): Promise<string> {
    const backoff = new BackoffTimer();
    let result: AttemptResult;
    for (;;) {
      result = await this.attempt(request);
      if (!shouldRetry(result) || backoff.numRetries >= this.config.maxRetries) break;
      await backoff.sleepUntilDeadline();
    }
    if ('error' in result) throw result.error;
    throwForStatus(result.status, result.content, request.errorContext ?? 'default');
    return result.content;
  }

  private async attempt(request: HttpRequest): Promise<AttemptResult> {
    const url = new URL(request.path, this.config.serverUrl);
    try {
      const response = await this.config.fetch(url, {
        method: request.method,
        headers: this.config.headers,
        redirect: 'manual',
      });
      return { status: response.status, content: await response.text() };
    } catch (error) {
      return { error: toConnectionError(error) };
    }
  }
}
