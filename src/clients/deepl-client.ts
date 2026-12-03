import { ArgumentError } from '../core/errors.ts';
import { HttpClient } from '../core/http-client.ts';
import {
  buildRequestHeaders,
  type DeepLClientOptions,
  resolveMaxRetries,
  resolveServerUrl,
} from '../core/options.ts';
import * as usage from '../domains/usage/operations.ts';
import type { Usage } from '../domains/usage/types.ts';

export class DeepLClient {
  private readonly http: HttpClient;

  constructor(authKey: string, options: DeepLClientOptions = {}) {
    const key = authKey.trim();
    if (key === '') {
      throw new ArgumentError('authKey must be a non-empty string');
    }
    this.http = new HttpClient({
      serverUrl: resolveServerUrl(key, options.serverUrl),
      headers: buildRequestHeaders(key, options),
      maxRetries: resolveMaxRetries(options.maxRetries),
      fetch: options.fetch ?? globalThis.fetch,
    });
  }

  /** Queries character and document usage during the current billing period. */
  getUsage(): Promise<Usage> {
    return usage.getUsage(this.http);
  }
}
