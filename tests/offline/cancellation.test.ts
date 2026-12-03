import { describe, expect, it } from 'bun:test';
import { realClock } from '../../src/core/clock.ts';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { fakeServer } from '../helpers/fake-server.ts';

/** Returns a signal that aborts with the returned reason after the given delay. */
function abortAfter(ms: number): { signal: AbortSignal; reason: Error } {
  const controller = new AbortController();
  const reason = new Error('cancelled by caller');
  setTimeout(() => controller.abort(reason), ms);
  return { signal: controller.signal, reason };
}

describe('signal option', () => {
  it('rejects with the abort reason, unwrapped, when the request in flight is aborted', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').hangs();
    const { signal, reason } = abortAfter(50);

    const error = await makeDeeplClient(server)
      .getUsage({ signal })
      .catch((e) => e);

    expect(error).toBe(reason);
  });

  it('rejects without sending a request when the signal is already aborted', async () => {
    const server = fakeServer();
    const controller = new AbortController();
    controller.abort();

    const error = await makeDeeplClient(server)
      .getUsage({ signal: controller.signal })
      .catch((e) => e);

    expect(error.name).toBe('AbortError');
    expect(error).not.toBeInstanceOf(deepl.DeepLError);
    expect(server.requests).toHaveLength(0);
  });

  it('stops retrying when aborted during the backoff sleep', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(503);
    const { signal, reason } = abortAfter(100);
    const started = Date.now();

    // A real clock: the backoff sleep must actually be in progress when the signal aborts.
    const error = await makeDeeplClient(server, { clock: realClock })
      .getUsage({ signal })
      .catch((e) => e);

    expect(error).toBe(reason);
    expect(Date.now() - started).toBeLessThan(900);
  });

  it('rejects with the abort reason while the response body is being read', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').replyWith(() => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"character_'));
        },
      });
      return new Response(body, { status: 200 });
    });
    const { signal, reason } = abortAfter(100);

    const error = await makeDeeplClient(server)
      .getUsage({ signal })
      .catch((e) => e);

    expect(error).toBe(reason);
  });
});
