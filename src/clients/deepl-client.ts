import { HttpClient } from '../core/http-client.ts';
import type { DeepLClientOptions } from '../core/options.ts';
import * as usage from '../domains/usage/operations.ts';
import type { Usage } from '../domains/usage/types.ts';

const DEFAULT_SERVER_URL = 'https://api.deepl.com';

export class DeepLClient {
  private readonly http: HttpClient;

  constructor(_authKey: string, options: DeepLClientOptions = {}) {
    this.http = new HttpClient({
      serverUrl: options.serverUrl ?? DEFAULT_SERVER_URL,
      fetch: options.fetch ?? globalThis.fetch,
    });
  }

  /** Queries character and document usage during the current billing period. */
  getUsage(): Promise<Usage> {
    return usage.getUsage(this.http);
  }
}
