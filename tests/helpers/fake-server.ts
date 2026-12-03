/**
 * A fetch stand-in for offline tests, playing the role nock plays in deepl-node's tests:
 * register the requests a test expects with their replies, hand `server.fetch` to the
 * client, and every request is answered in-process. A request that matches no
 * registered route fails the test.
 *
 * Like the real fetch, a pending request rejects with the signal's reason when its signal
 * aborts, which lets tests exercise timeouts with a reply that never arrives.
 */

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RecordedRequest {
  method: string;
  url: URL;
  headers: Headers;
  body: string;
  /** The body parsed as JSON. */
  json(): unknown;
  /** The body parsed as a URL-encoded form. */
  form(): URLSearchParams;
}

type Handler = (request: Request) => Response | Promise<Response>;

interface Route {
  method: Method;
  path: string;
  handler: Handler;
  remaining: number;
}

export interface RouteBuilder {
  /** Answers the next `count` matching requests, once by default. */
  times(count: number): RouteBuilder;
  reply(status: number, body?: unknown, headers?: Record<string, string>): void;
  /** Rejects the request like fetch does on a network failure. */
  throws(error: unknown): void;
  /** Never answers; the request ends only when its signal aborts. */
  hangs(): void;
  /** Answers with a custom response. */
  replyWith(handler: Handler): void;
}

export interface FakeServer {
  fetch: typeof fetch;
  requests: RecordedRequest[];
  on(method: Method, path: string): RouteBuilder;
  pending(): string[];
}

// The Response constructor refuses a body for these statuses.
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

export function jsonResponse(
  status: number,
  body: unknown = '',
  headers?: Record<string, string>,
): Response {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return new Response(NULL_BODY_STATUSES.has(status) ? null : text, { status, headers });
}

/** An error shaped like Bun's fetch network errors: a TypeError with a `code`. */
export function bunNetworkError(code: string): TypeError {
  return Object.assign(new TypeError(`${code}: network failure`), { code });
}

/** An error shaped like Node's (undici) fetch network errors: the code is on the cause. */
export function nodeNetworkError(code: string): TypeError {
  const cause = Object.assign(new Error(`${code}: network failure`), { code });
  return new TypeError('fetch failed', { cause });
}

/** A 200 response whose body sends a few bytes and then fails, like a connection dropped mid-read. */
export function cutOffBodyResponse(): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"character_'));
      controller.error(new TypeError('socket hang up'));
    },
  });
  return new Response(body, { status: 200 });
}

function abortable<T>(promise: Promise<T>, signal: AbortSignal | null | undefined): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

export function fakeServer(): FakeServer {
  const routes: Route[] = [];
  const requests: RecordedRequest[] = [];

  const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const body = await request.clone().text();
    requests.push({
      method: request.method,
      url,
      headers: request.headers,
      body,
      json: () => JSON.parse(body),
      form: () => new URLSearchParams(body),
    });
    const route = routes.find(
      (r) => r.remaining > 0 && r.method === request.method && r.path === url.pathname,
    );
    if (!route) {
      throw new Error(`fakeServer: unexpected request ${request.method} ${url.pathname}`);
    }
    route.remaining--;
    return abortable(
      Promise.resolve().then(() => route.handler(request)),
      init?.signal,
    );
  };

  return {
    fetch: fakeFetch as typeof fetch,
    requests,
    on(method, path) {
      let count = 1;
      const add = (handler: Handler) => {
        routes.push({ method, path, handler, remaining: count });
      };
      const builder: RouteBuilder = {
        times(n) {
          count = n;
          return builder;
        },
        reply(status, body, headers) {
          add(() => jsonResponse(status, body, headers));
        },
        throws(error) {
          add(() => Promise.reject(error));
        },
        hangs() {
          add(() => new Promise<Response>(() => {}));
        },
        replyWith(handler) {
          add(handler);
        },
      };
      return builder;
    },
    pending() {
      return routes.filter((r) => r.remaining > 0).map((r) => `${r.method} ${r.path}`);
    },
  };
}
