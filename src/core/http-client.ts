import { type ErrorContext, throwForStatus } from './status.ts';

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

export class HttpClient {
  constructor(private readonly config: HttpClientConfig) {}

  /** Sends the request and returns the body of a 2xx response; throws a DeepLError otherwise. */
  async request(request: HttpRequest): Promise<string> {
    const url = new URL(request.path, this.config.serverUrl);
    const response = await this.config.fetch(url, {
      method: request.method,
      headers: this.config.headers,
      redirect: 'manual',
    });
    const content = await response.text();
    throwForStatus(response.status, content, request.errorContext ?? 'default');
    return content;
  }
}
