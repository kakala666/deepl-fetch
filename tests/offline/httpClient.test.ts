import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { bunNetworkError, fakeServer, nodeNetworkError } from '../helpers/fake-server.ts';

const usage = { character_count: 1, character_limit: 2 };

describe('HttpClient retries', () => {
  it.each([[429], [500], [503]])('retries when the server answers %i', async (status) => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(status);
    server.on('GET', '/v2/usage').reply(200, usage);

    const result = await makeDeeplClient(server).getUsage();

    expect(result.character?.count).toBe(1);
    expect(server.requests).toHaveLength(2);
  });

  it('makes maxRetries retries after the first attempt', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').times(2).reply(500);
    server.on('GET', '/v2/usage').reply(200, usage);

    await makeDeeplClient(server, { maxRetries: 2 }).getUsage();

    expect(server.requests).toHaveLength(3);
  });

  it('does not retry when maxRetries is 0', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(500);

    await expect(makeDeeplClient(server, { maxRetries: 0 }).getUsage()).rejects.toThrow(
      /Unexpected status code: 500/,
    );
    expect(server.requests).toHaveLength(1);
  });

  describe.each([
    ['Bun', bunNetworkError],
    ['Node', nodeNetworkError],
  ])('network errors shaped like %s', (_, networkError) => {
    it.each([
      ['ECONNRESET'],
      ['ECONNREFUSED'],
      ['ENOTFOUND'],
      ['EAI_AGAIN'],
      ['EHOSTUNREACH'],
      ['ENETUNREACH'],
      ['ENETDOWN'],
      ['ETIMEDOUT'],
      ['EPIPE'],
    ])('retries after the network error %s', async (code) => {
      const server = fakeServer();
      server.on('GET', '/v2/usage').throws(networkError(code));
      server.on('GET', '/v2/usage').reply(200, usage);

      const result = await makeDeeplClient(server).getUsage();

      expect(result.character?.count).toBe(1);
    });

    it.each([['CERT_HAS_EXPIRED'], ['DEPTH_ZERO_SELF_SIGNED_CERT']])(
      'does not retry the non-transient network error %s',
      async (code) => {
        const server = fakeServer();
        server.on('GET', '/v2/usage').throws(networkError(code));

        const error = await makeDeeplClient(server)
          .getUsage()
          .catch((e) => e);

        expect(error).toBeInstanceOf(deepl.ConnectionError);
        expect(error.shouldRetry).toBe(false);
        expect(server.requests).toHaveLength(1);
      },
    );
  });

  it('wraps the network error in ConnectionError.error', async () => {
    const server = fakeServer();
    const cause = bunNetworkError('ECONNREFUSED');
    server.on('GET', '/v2/usage').throws(cause);

    const error = await makeDeeplClient(server, { maxRetries: 0 })
      .getUsage()
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.ConnectionError);
    expect(error.message).toStartWith('Connection failure: ');
    expect(error.error).toBe(cause);
    expect(error.shouldRetry).toBe(true);
  });
});
