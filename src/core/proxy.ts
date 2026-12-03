import { ArgumentError } from './errors.ts';

/**
 * Optional proxy configuration, may be specified as proxy in HttpClientOptions.
 * @see HttpClientOptions.proxy
 */
export interface ProxyConfig {
  host: string;
  port: number;
  auth?: {
    username: string;
    password: string;
  };
  protocol?: string;
}

interface RuntimeGlobals {
  Bun?: unknown;
  Deno?: {
    createHttpClient(options: {
      proxy: { url: string; basicAuth?: { username: string; password: string } };
    }): unknown;
  };
}

/** The proxy as a validated http or https URL. */
function proxyUrl(proxy: ProxyConfig | string): URL {
  // The value is left out of the message: it may contain credentials (user:password@).
  const message = 'proxy must be an http or https URL with a host';
  let url: URL;
  try {
    if (typeof proxy === 'string') {
      url = new URL(proxy);
    } else {
      url = new URL(`${proxy.protocol ?? 'http'}://${proxy.host}:${proxy.port}`);
      if (proxy.auth) {
        url.username = encodeURIComponent(proxy.auth.username);
        url.password = encodeURIComponent(proxy.auth.password);
      }
    }
  } catch {
    throw new ArgumentError(message);
  }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.hostname === '') {
    throw new ArgumentError(message);
  }
  return url;
}

/**
 * Returns a fetch that sends every request through the proxy, as the runtime supports it: Bun
 * takes the proxy URL as the `proxy` option of fetch, Deno an HTTP client made with
 * Deno.createHttpClient. Other runtimes have no proxy support in fetch; there, an ArgumentError
 * explains the alternatives.
 */
export function withProxy(fetchFn: typeof fetch, proxy: ProxyConfig | string | undefined) {
  if (proxy === undefined) return fetchFn;
  const url = proxyUrl(proxy);
  const runtime = globalThis as RuntimeGlobals;

  if (runtime.Bun) {
    const href = url.href.replace(/\/$/, '');
    return ((input, init) =>
      fetchFn(input, Object.assign({}, init, { proxy: href }))) as typeof fetch;
  }

  if (runtime.Deno) {
    const basicAuth = url.username
      ? {
          username: decodeURIComponent(url.username),
          password: decodeURIComponent(url.password),
        }
      : undefined;
    const proxyUrlWithoutAuth = `${url.protocol}//${url.host}`;
    const client = runtime.Deno.createHttpClient({
      proxy: { url: proxyUrlWithoutAuth, ...(basicAuth ? { basicAuth } : {}) },
    });
    return ((input, init) => fetchFn(input, Object.assign({}, init, { client }))) as typeof fetch;
  }

  throw new ArgumentError(
    'The proxy option is supported on Bun and Deno. On Node.js, pass a fetch that uses a proxy ' +
      'agent (for example undici ProxyAgent) as the fetch option, or set HTTPS_PROXY and ' +
      'NODE_USE_ENV_PROXY=1.',
  );
}
