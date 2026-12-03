import { CLOCK, type Clock } from '../../src/core/clock.ts';
import * as deepl from '../../src/index.ts';
import type { FakeServer } from './fake-server.ts';
import { virtualClock } from './virtual-clock.ts';

export const serverUrl = 'https://api.deepl.com';

/**
 * A DeepLClient that sends its requests to the fake server. It runs on a virtual clock unless
 * the options pass one: backoff sleeps between retries then return at once.
 */
export function makeDeeplClient(
  server: FakeServer,
  options?: deepl.DeepLClientOptions & { authKey?: string; clock?: Clock },
): deepl.DeepLClient {
  const { authKey = 'k', clock = virtualClock(), ...clientOptions } = options ?? {};
  return new deepl.DeepLClient(authKey, {
    serverUrl,
    fetch: server.fetch,
    ...clientOptions,
    [CLOCK]: clock,
  } as deepl.DeepLClientOptions);
}

/** A DeepLAdminClient that sends its requests to the fake server, on a virtual clock. */
export function makeAdminClient(
  server: FakeServer,
  options?: deepl.DeepLAdminClientOptions & { adminKey?: string; clock?: Clock },
): deepl.DeepLAdminClient {
  const { adminKey = 'k:adm', clock = virtualClock(), ...clientOptions } = options ?? {};
  return new deepl.DeepLAdminClient(adminKey, {
    serverUrl,
    fetch: server.fetch,
    ...clientOptions,
    [CLOCK]: clock,
  } as deepl.DeepLAdminClientOptions);
}
