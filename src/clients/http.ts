import { clockFrom } from '../core/clock.ts';
import { ArgumentError } from '../core/errors.ts';
import { HttpClient } from '../core/http-client.ts';
import { silentLogger } from '../core/logger.ts';
import {
  buildRequestHeaders,
  DEFAULT_MIN_TIMEOUT,
  type HttpClientOptions,
  resolveMaxRetries,
  resolveServerUrl,
} from '../core/options.ts';
import { withProxy } from '../core/proxy.ts';

/** Validates and trims an auth key; throws ArgumentError for an empty one. */
export function checkAuthKey(authKey: string, name: string): string {
  const key = authKey.trim();
  if (key === '') {
    throw new ArgumentError(`${name} must be a non-empty string`);
  }
  return key;
}

/**
 * The HTTP clients of a DeepL API client: `api` sends the auth key and custom headers; `storage`,
 * for pre-signed storage URLs, sends only the User-Agent, so it cannot leak them.
 */
export function createHttpClients(
  key: string,
  serverUrl: string | undefined,
  options: HttpClientOptions,
): { api: HttpClient; storage: HttpClient } {
  const headers = buildRequestHeaders(key, options);
  const config = {
    serverUrl: resolveServerUrl(key, serverUrl),
    maxRetries: resolveMaxRetries(options.maxRetries),
    minTimeout: options.minTimeout ?? DEFAULT_MIN_TIMEOUT,
    fetch: withProxy(options.fetch ?? globalThis.fetch, options.proxy),
    clock: clockFrom(options),
    logger: options.logger ?? silentLogger,
  };
  return {
    api: new HttpClient({ ...config, headers }),
    storage: new HttpClient({
      ...config,
      headers: new Headers({ 'User-Agent': headers.get('user-agent') ?? '' }),
    }),
  };
}
