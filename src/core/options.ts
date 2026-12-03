import { VERSION } from '../version.ts';
import { ArgumentError } from './errors.ts';
import type { Logger } from './logger.ts';
import { type AppInfo, buildUserAgent } from './platform.ts';
import type { ProxyConfig } from './proxy.ts';

/** Options for the HTTP behaviour of a client. */
export interface HttpClientOptions {
  /**
   * HTTP headers attached to every HTTP request. By default, no extra headers are used. Note that
   * during client initialization headers for Authorization and User-Agent are added. A header in
   * this option replaces the library's header of the same name (in any casing), including
   * Authorization and User-Agent. Content-Type, Content-Length, Transfer-Encoding and Host
   * headers in this option are ignored.
   */
  headers?: Record<string, string>;

  /**
   * The maximum number of retries after the first attempt, per request. By default, 5 retries
   * are made (6 attempts in total); 0 disables retries. A negative or non-integer value throws
   * an ArgumentError.
   */
  maxRetries?: number;

  /**
   * Timeout for each HTTP request attempt, in milliseconds: sending the request and waiting for
   * the response headers; while the response body is read, it bounds each pause between data.
   * The default timeout if this value is unspecified is 10 seconds (10000).
   */
  minTimeout?: number;

  /**
   * The fetch implementation used for every request; defaults to the runtime's global fetch.
   * Use it to route requests through a proxy agent, or to intercept requests in tests.
   */
  fetch?: typeof fetch;

  /**
   * Define the host, port and protocol of the proxy server, either as a ProxyConfig or as a
   * proxy URL such as 'http://user:pass@proxy.example.com:3128'. A proxy URL must use http or
   * https and have a host; any other string throws an ArgumentError. Supported on Bun and Deno;
   * on Node.js, pass a fetch that uses a proxy agent instead.
   */
  proxy?: ProxyConfig | string;

  /**
   * Define if the library is allowed to send more detailed information about which platform
   * it is running on with each API call. Defaults to true if undefined.
   */
  sendPlatformInfo?: boolean;

  /** Identifies the application using this client library, will be sent in the `User-Agent` header. */
  appInfo?: AppInfo;

  /**
   * Receives log messages: requests, responses and retries at info level, request and response
   * bodies at debug level. Pass `console` to print them. By default nothing is logged.
   */
  logger?: Logger;
}

/** Options that can be specified when constructing a DeepLClient. */
export interface DeepLClientOptions extends HttpClientOptions {
  /**
   * Base URL of DeepL API, can be overridden for example for testing purposes. Must be an
   * absolute http/https URL. By default, the correct DeepL API URL is selected based on the
   * user account type (free or paid).
   */
  serverUrl?: string;
}

const PRO_SERVER_URL = 'https://api.deepl.com';
const FREE_SERVER_URL = 'https://api-free.deepl.com';
export const DEFAULT_MAX_RETRIES = 5;
export const DEFAULT_MIN_TIMEOUT = 10_000;

const IGNORED_CUSTOM_HEADERS = new Set([
  'content-type',
  'content-length',
  'transfer-encoding',
  'host',
]);

/** Returns true if the given auth key belongs to a DeepL API Free account. */
export function isFreeAccountAuthKey(authKey: string): boolean {
  return authKey.endsWith(':fx');
}

/** The server URL the client sends requests to: the option, or the API matching the key. */
export function resolveServerUrl(authKey: string, serverUrl: string | undefined): string {
  if (serverUrl === undefined) {
    return isFreeAccountAuthKey(authKey) ? FREE_SERVER_URL : PRO_SERVER_URL;
  }
  // The value is left out of the message: it may contain credentials (user:password@).
  const message = 'serverUrl must be an absolute http or https URL with a host';
  let url: URL;
  try {
    url = new URL(serverUrl);
  } catch {
    throw new ArgumentError(message);
  }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.hostname === '') {
    throw new ArgumentError(message);
  }
  return serverUrl;
}

/** The validated maximum number of retries per request. */
export function resolveMaxRetries(maxRetries: number | undefined): number {
  if (maxRetries === undefined) return DEFAULT_MAX_RETRIES;
  if (!Number.isInteger(maxRetries) || maxRetries < 0) {
    throw new ArgumentError(`maxRetries must be a non-negative integer, got: ${maxRetries}`);
  }
  return maxRetries;
}

/**
 * Builds the headers sent with every request: authorization, User-Agent and any custom headers
 * from the options. A custom header replaces the library's header of the same name in any casing.
 */
export function buildRequestHeaders(authKey: string, options: HttpClientOptions): Headers {
  const headers = new Headers({
    Authorization: `DeepL-Auth-Key ${authKey}`,
    'User-Agent': buildUserAgent(VERSION, options.sendPlatformInfo !== false, options.appInfo),
  });
  for (const [name, value] of Object.entries(options.headers ?? {})) {
    // The request body and connection decide these, per request.
    if (IGNORED_CUSTOM_HEADERS.has(name.toLowerCase())) continue;
    headers.set(name, value);
  }
  return headers;
}
