import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import {
  bunNetworkError,
  cutOffBodyResponse,
  fakeServer,
  nodeNetworkError,
} from '../helpers/fake-server.ts';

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

  it('retries a network error that carries no code', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').throws(new TypeError('error sending request'));
    server.on('GET', '/v2/usage').reply(200, usage);

    const result = await makeDeeplClient(server).getUsage();

    expect(result.character?.count).toBe(1);
  });

  it('retries a response body cut off mid-read', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').replyWith(cutOffBodyResponse);
    server.on('GET', '/v2/usage').reply(200, usage);

    const result = await makeDeeplClient(server).getUsage();

    expect(result.character?.count).toBe(1);
  });

  it('reports shouldRetry true for a response body cut off mid-read', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').replyWith(cutOffBodyResponse);

    const error = await makeDeeplClient(server, { maxRetries: 0 })
      .getUsage()
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.ConnectionError);
    expect(error.shouldRetry).toBe(true);
  });

  it('throws ConnectionError when the server does not answer in time', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').hangs();

    const error = await makeDeeplClient(server, { maxRetries: 0, minTimeout: 200 })
      .getUsage()
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.ConnectionError);
    expect(error.shouldRetry).toBe(true);
  });

  it('retries after a timeout', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').hangs();
    server.on('GET', '/v2/usage').reply(200, usage);

    const result = await makeDeeplClient(server, { maxRetries: 1, minTimeout: 200 }).getUsage();

    expect(result.character?.count).toBe(1);
  });

  it('reads a response body that keeps arriving for longer than the timeout', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').replyWith(() => {
      const encoder = new TextEncoder();
      const parts = ['{"character_count": 1,', ' ', '"character_limit": 10}'];
      const body = new ReadableStream<Uint8Array>({
        async pull(controller) {
          const part = parts.shift();
          if (part === undefined) {
            controller.close();
            return;
          }
          await Bun.sleep(500);
          controller.enqueue(encoder.encode(part));
        },
      });
      return new Response(body, { status: 200 });
    });

    // The only attempt has a timeout of 1 s, from the backoff deadline; the body takes 1.5 s
    // in pauses of 0.5 s.
    const result = await makeDeeplClient(server, { maxRetries: 0, minTimeout: 200 }).getUsage();

    expect(result.character?.count).toBe(1);
  });

  it('times out a response body that stops arriving', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').replyWith(() => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"character_'));
        },
      });
      return new Response(body, { status: 200 });
    });

    const error = await makeDeeplClient(server, { maxRetries: 0, minTimeout: 200 })
      .getUsage()
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.ConnectionError);
    expect(error.shouldRetry).toBe(true);
  });
});

describe('HttpClient logging', () => {
  function recordingLogger() {
    const debug: string[] = [];
    const info: string[] = [];
    const logger: deepl.Logger = {
      debug: (message) => debug.push(message),
      info: (message) => info.push(message),
    };
    return { logger, debug, info };
  }

  it('logs request, trace and response details at debug level', async () => {
    const server = fakeServer();
    server
      .on('POST', '/v2/translate')
      .reply(
        200,
        { translations: [{ detected_source_language: 'EN', text: 'a', billed_characters: 1 }] },
        { 'x-trace-id': 'trace-1' },
      );
    const { logger, debug } = recordingLogger();

    await makeDeeplClient(server, { logger }).translateText('Hello', null, 'de');

    expect(debug).toHaveLength(3);
    expect(debug[0]).toStartWith('Request details: ');
    expect(debug[0]).toContain('"Hello"');
    expect(debug[1]).toBe('Trace details:, xTraceId = trace-1');
    expect(debug[2]).toStartWith('Response details:, content = ');
  });

  it('logs the request and the response status at info level', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(200, usage);
    const { logger, info } = recordingLogger();

    await makeDeeplClient(server, { logger }).getUsage();

    expect(info).toEqual([
      'Request to DeepL API GET /v2/usage',
      'DeepL API response GET /v2/usage 200',
    ]);
  });

  it('logs each retry at info level', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(503);
    server.on('GET', '/v2/usage').reply(200, usage);
    const { logger, info } = recordingLogger();

    await makeDeeplClient(server, { logger }).getUsage();

    expect(
      info.some((message) => message.startsWith('Starting retry 1 for request GET /v2/usage')),
    ).toBe(true);
  });

  it('never logs the auth key', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(200, usage);
    const { logger, debug, info } = recordingLogger();

    await makeDeeplClient(server, { logger, authKey: 'secret-key' }).getUsage();

    expect([...debug, ...info].join('\n')).not.toContain('secret-key');
  });
});
