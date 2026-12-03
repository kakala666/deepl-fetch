import * as deepl from '../../src/index.ts';
import type { FakeServer } from './fake-server.ts';

export const serverUrl = 'https://api.deepl.com';

export function makeDeeplClient(
  server: FakeServer,
  options?: deepl.DeepLClientOptions & { authKey?: string },
): deepl.DeepLClient {
  return new deepl.DeepLClient(options?.authKey ?? 'k', {
    serverUrl,
    fetch: server.fetch,
    ...options,
  });
}
