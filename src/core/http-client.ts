export interface HttpRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
}

export interface HttpClientConfig {
  serverUrl: string;
  headers: Headers;
  maxRetries: number;
  fetch: typeof fetch;
}

export class HttpClient {
  constructor(private readonly config: HttpClientConfig) {}

  async request(request: HttpRequest): Promise<string> {
    const url = new URL(request.path, this.config.serverUrl);
    const response = await this.config.fetch(url, {
      method: request.method,
      headers: this.config.headers,
    });
    return response.text();
  }
}
