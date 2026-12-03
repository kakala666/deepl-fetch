/** Options for the DeepLClient constructor. */
export interface DeepLClientOptions {
  /** Base URL of the DeepL API, for example to use a mock server. */
  serverUrl?: string;
  /**
   * The fetch implementation used for every request; defaults to the runtime's global fetch.
   * Use it to route requests through a proxy agent, or to intercept requests in tests.
   */
  fetch?: typeof fetch;
}
