/**
 * A fetch stand-in for offline tests, playing the role nock plays in deepl-node's tests:
 * register the requests a test expects with their replies, hand `server.fetch` to the
 * client, and every request is answered in-process. A request that matches no
 * registered route fails the test.
 */

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RecordedRequest {
  method: string;
  url: URL;
  headers: Headers;
  body: string;
}

interface Route {
  method: Method;
  path: string;
  status: number;
  body: unknown;
  used: boolean;
}

export interface FakeServer {
  fetch: typeof fetch;
  requests: RecordedRequest[];
  on(method: Method, path: string): { reply(status: number, body?: unknown): void };
  pending(): string[];
}

export function fakeServer(): FakeServer {
  const routes: Route[] = [];
  const requests: RecordedRequest[] = [];

  const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    requests.push({
      method: request.method,
      url,
      headers: request.headers,
      body: await request.text(),
    });
    const route = routes.find(
      (r) => !r.used && r.method === request.method && r.path === url.pathname,
    );
    if (!route) {
      throw new Error(`fakeServer: unexpected request ${request.method} ${url.pathname}`);
    }
    route.used = true;
    const body = typeof route.body === 'string' ? route.body : JSON.stringify(route.body);
    // The Response constructor refuses a body for these statuses.
    const nullBody = [101, 204, 205, 304].includes(route.status);
    return new Response(nullBody ? null : body, { status: route.status });
  };

  return {
    fetch: fakeFetch as typeof fetch,
    requests,
    on(method, path) {
      return {
        reply(status, body = '') {
          routes.push({ method, path, status, body, used: false });
        },
      };
    },
    pending() {
      return routes.filter((r) => !r.used).map((r) => `${r.method} ${r.path}`);
    },
  };
}
