import type { Clock } from './clock.ts';
import { ConnectionError, DeepLError } from './errors.ts';
import { type Logger, withDetails } from './logger.ts';
import { isUnsentRequestError, toConnectionError } from './network.ts';
import { BackoffTimer } from './retry.ts';
import { type ErrorContext, isRetryableStatus, throwForStatus } from './status.ts';

/** A request body: JSON, a URL-encoded form, multipart form data, or raw bytes of a type. */
export type RequestBody =
  | { json: unknown }
  | { form: URLSearchParams }
  | { multipart: FormData }
  | { raw: Blob; contentType: string };

export interface HttpRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /**
   * Path appended to the server URL, or an absolute URL, such as a pre-signed storage URL,
   * that is used as given.
   */
  path: string;
  query?: URLSearchParams;
  body?: RequestBody;
  errorContext?: ErrorContext;
  signal?: AbortSignal | undefined;
  /**
   * Set for requests that create a resource: they are retried only when the server cannot have
   * processed them (HTTP 429, or a request that was never sent), so a retry never creates a
   * duplicate.
   */
  createsResource?: boolean;
}

export interface HttpClientConfig {
  serverUrl: string;
  headers: Headers;
  maxRetries: number;
  minTimeout: number;
  fetch: typeof fetch;
  clock: Clock;
  logger: Logger;
}

/** A response: its body read as text, or for a streamed 2xx response, the body stream. */
type Received =
  | { status: number; content: string }
  | { status: number; stream: ReadableStream<Uint8Array> };

/**
 * The outcome of one attempt: a response, or a connection error. `unsent` marks a request that
 * never reached the server; `cutOff` a response whose body failed mid-read.
 */
type AttemptResult = Received | { error: ConnectionError; unsent: boolean; cutOff: boolean };

function shouldRetry(result: AttemptResult, createsResource: boolean): boolean {
  if ('error' in result) {
    return createsResource ? result.unsent : result.error.shouldRetry;
  }
  return createsResource ? result.status === 429 : isRetryableStatus(result.status);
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

/**
 * Reads a body chunk by chunk, restarting the timeout whenever data arrives. A pending read
 * rejects with the timeout's reason when it aborts.
 */
class TimedReader {
  private readonly reader: ReadableStreamDefaultReader<Uint8Array>;
  private readonly aborted: Promise<never>;

  constructor(
    body: ReadableStream<Uint8Array>,
    private readonly timeout: IdleTimeout,
  ) {
    const reader = body.getReader();
    this.reader = reader;
    this.aborted = new Promise<never>((_, reject) => {
      const onAbort = () => {
        reject(timeout.signal.reason);
        reader.cancel().catch(() => {});
      };
      if (timeout.signal.aborted) onAbort();
      else timeout.signal.addEventListener('abort', onAbort, { once: true });
    });
    // Observed by every read; this keeps a late abort from being an unhandled rejection.
    this.aborted.catch(() => {});
  }

  /** The next chunk, or undefined at the end of the body. */
  async read(): Promise<Uint8Array | undefined> {
    const { done, value } = await Promise.race([this.reader.read(), this.aborted]);
    // Cancelling the reader on timeout can end the stream before the race sees the rejection.
    if (this.timeout.signal.aborted) throw this.timeout.signal.reason;
    if (done) return undefined;
    this.timeout.restart();
    return value;
  }

  cancel(reason?: unknown): Promise<void> {
    return this.reader.cancel(reason);
  }
}

async function readText(response: Response, timeout: IdleTimeout): Promise<string> {
  if (!response.body) return '';
  const reader = new TimedReader(response.body, timeout);
  const decoder = new TextDecoder();
  let text = '';
  for (let chunk = await reader.read(); chunk !== undefined; chunk = await reader.read()) {
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

/**
 * The body as a stream that keeps the attempt's timeout running while it is read. A read that
 * fails, cut off or timed out, errors the stream with a retryable ConnectionError; a caller
 * abort errors it with the caller's reason.
 */
function timedStream(
  body: ReadableStream<Uint8Array>,
  timeout: IdleTimeout,
  callerSignal: AbortSignal | undefined,
): ReadableStream<Uint8Array> {
  const reader = new TimedReader(body, timeout);
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const chunk = await reader.read();
        if (chunk === undefined) {
          timeout.clear();
          controller.close();
        } else {
          controller.enqueue(chunk);
        }
      } catch (error) {
        timeout.clear();
        if (callerSignal?.aborted) {
          controller.error(callerSignal.reason);
        } else if (error instanceof ConnectionError) {
          controller.error(error);
        } else {
          const cutOff = toConnectionError(error);
          cutOff.shouldRetry = true;
          controller.error(cutOff);
        }
      }
    },
    cancel(reason) {
      timeout.clear();
      return reader.cancel(reason);
    },
  });
}

/**
 * The headers and fetch body for a request body. For multipart form data, fetch sets the
 * Content-Type itself, as it includes the boundary.
 */
function encodeBody(
  baseHeaders: Headers,
  body: RequestBody | undefined,
): { headers: Headers; body?: string | URLSearchParams | FormData | Blob } {
  const headers = new Headers(baseHeaders);
  if (body === undefined) return { headers };
  if ('json' in body) {
    headers.set('Content-Type', 'application/json');
    return { headers, body: JSON.stringify(body.json) };
  }
  if ('form' in body) {
    headers.set('Content-Type', 'application/x-www-form-urlencoded');
    return { headers, body: body.form };
  }
  if ('raw' in body) {
    headers.set('Content-Type', body.contentType);
    return { headers, body: body.raw };
  }
  return { headers, body: body.multipart };
}

/** The request body as text for the debug log; files are described, not logged. */
function describeBody(request: HttpRequest): string {
  const { body } = request;
  if (body === undefined) return request.query?.toString() ?? '';
  if ('json' in body) return JSON.stringify(body.json);
  if ('form' in body) return body.form.toString();
  if ('raw' in body) return `${body.raw.size} bytes of ${body.contentType}`;
  return `multipart: ${[...body.multipart.keys()].join(', ')}`;
}

/** The request URL: an absolute URL as given, or the path appended to the server URL. */
function requestUrl(serverUrl: string, request: HttpRequest): URL {
  if (/^https?:\/\//i.test(request.path)) return new URL(request.path);
  // Appended rather than resolved, which keeps a path prefix of the server URL.
  const url = new URL(serverUrl);
  url.pathname = url.pathname.replace(/\/+$/, '') + request.path;
  // URLSearchParams writes a space as '+'; in a query string %20 is unambiguous. A literal '+'
  // is already escaped as %2B, so every '+' left is a space.
  if (request.query) url.search = request.query.toString().replace(/\+/g, '%20');
  return url;
}

export class HttpClient {
  constructor(private readonly config: HttpClientConfig) {}

  /** The clock of this client, for operations that wait, such as polling. */
  get clock(): Clock {
    return this.config.clock;
  }

  /** The logger of this client. */
  get logger(): Logger {
    return this.config.logger;
  }

  /**
   * Sends the request, retrying transient failures with exponential backoff, and returns the
   * body of a 2xx response; throws a DeepLError otherwise.
   */
  async request(request: HttpRequest): Promise<string> {
    return (await this.requestWithStatus(request)).content;
  }

  /** Like request(), but also returns the status code of the 2xx response. */
  async requestWithStatus(request: HttpRequest): Promise<{ status: number; content: string }> {
    const received = await this.send(request, false);
    return { status: received.status, content: 'content' in received ? received.content : '' };
  }

  /**
   * Like request(), but returns the body of a 2xx response as a stream, for downloads. The
   * attempt's timeout bounds each pause while the stream is read.
   */
  async requestStream(request: HttpRequest): Promise<ReadableStream<Uint8Array>> {
    const received = await this.send(request, true);
    return 'stream' in received ? received.stream : new Blob([received.content]).stream();
  }

  private async send(request: HttpRequest, streamBody: boolean): Promise<Received> {
    request.signal?.throwIfAborted();
    const { logger } = this.config;
    // A pre-signed URL carries its signature in the query, which must not be logged.
    const target = `${request.method} ${request.path.split('?')[0]}`;
    logger.info(`Request to DeepL API ${target}`);
    logger.debug(`Request details: ${describeBody(request)}`);
    const createsResource = request.createsResource === true;
    const backoff = new BackoffTimer(this.config.clock);
    let result: AttemptResult;
    for (;;) {
      const timeoutMs = Math.max(this.config.minTimeout, backoff.timeUntilDeadline());
      result = await this.attempt(request, timeoutMs, streamBody);
      if (!shouldRetry(result, createsResource) || backoff.numRetries >= this.config.maxRetries) {
        break;
      }
      if ('error' in result) {
        logger.debug(`Encountered a retryable-error: ${result.error.message}`);
      }
      logger.info(
        `Starting retry ${backoff.numRetries + 1} for request ${target}` +
          ` after sleeping for ${backoff.timeUntilDeadline()} ms.`,
      );
      await backoff.sleepUntilDeadline(request.signal);
    }
    if ('error' in result) {
      if (createsResource) {
        // Only an unsent request is safe to repeat; a cut-off body is still reported as
        // retryable, and the caller decides whether to repeat the request.
        result.error.shouldRetry = result.unsent || result.cutOff;
      }
      throw result.error;
    }
    logger.info(`DeepL API response ${target} ${result.status}`);
    if ('stream' in result) return result;
    logger.debug(withDetails('Response details:', { content: result.content }));
    try {
      throwForStatus(result.status, result.content, request.errorContext ?? 'default');
    } catch (error) {
      // A 5xx may come after the server processed the request: only a 429 is safe to repeat.
      if (createsResource && error instanceof DeepLError) {
        error.shouldRetry = result.status === 429;
      }
      throw error;
    }
    return result;
  }

  private async attempt(
    request: HttpRequest,
    timeoutMs: number,
    streamBody: boolean,
  ): Promise<AttemptResult> {
    const url = requestUrl(this.config.serverUrl, request);
    const { headers, body } = encodeBody(this.config.headers, request.body);
    const timeout = new IdleTimeout(timeoutMs, request.signal);
    let responded = false;
    let streaming = false;
    try {
      const response = await this.config.fetch(url, {
        method: request.method,
        headers,
        body,
        redirect: 'manual',
        signal: timeout.signal,
      });
      responded = true;
      timeout.restart();
      this.config.logger.debug(
        withDetails('Trace details:', { xTraceId: response.headers.get('x-trace-id') }),
      );
      if (streamBody && response.ok && response.body) {
        // The stream's reader clears the timeout when the body ends or fails.
        streaming = true;
        return {
          status: response.status,
          stream: timedStream(response.body, timeout, request.signal),
        };
      }
      return { status: response.status, content: await readText(response, timeout) };
    } catch (error) {
      // Caller cancellation is never wrapped or retried.
      if (request.signal?.aborted) throw request.signal.reason;
      const timedOut = timeout.signal.aborted && timeout.signal.reason instanceof ConnectionError;
      return {
        error: timedOut ? (timeout.signal.reason as ConnectionError) : toConnectionError(error),
        unsent: !responded && !timedOut && isUnsentRequestError(error),
        cutOff: responded,
      };
    } finally {
      if (!streaming) timeout.clear();
    }
  }
}
