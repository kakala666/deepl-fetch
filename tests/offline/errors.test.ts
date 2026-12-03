import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { fakeServer } from '../helpers/fake-server.ts';

describe('error mapping', () => {
  it.each([
    [400, deepl.DeepLError, 'Bad request, message: m, detail: d', false],
    [401, deepl.AuthorizationError, 'Authorization failure, check auth_key, message: m', false],
    [403, deepl.AuthorizationError, 'Authorization failure, check auth_key, message: m', false],
    [404, deepl.NotFoundError, 'Not found, message: m', false],
    [413, deepl.DeepLError, 'Unexpected status code: 413 Payload Too Large, message: m', false],
    [429, deepl.TooManyRequestsError, 'Too many requests', true],
    [456, deepl.QuotaExceededError, 'Quota for this billing period has been exceeded', false],
    [500, deepl.DeepLError, 'Unexpected status code: 500 Internal Server Error', true],
    [503, deepl.DeepLError, 'Service unavailable, message: m', true],
  ] as const)('throws for status %i', async (status, errorClass, message, shouldRetry) => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(status, { message: 'm', detail: 'd' });

    const error = await makeDeeplClient(server, { maxRetries: 0 })
      .getUsage()
      .catch((e) => e);

    expect(error).toBeInstanceOf(errorClass);
    expect(error.message).toContain(message);
    expect(error.httpStatusCode).toBe(status);
    expect(error.shouldRetry).toBe(shouldRetry);
  });

  it.each([[300], [304]])(
    'throws DeepLError carrying the status for an unfollowed %i response',
    async (status) => {
      const server = fakeServer();
      server.on('GET', '/v2/usage').reply(status);

      const error = await makeDeeplClient(server)
        .getUsage()
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.DeepLError);
      expect(error.httpStatusCode).toBe(status);
      expect(error.shouldRetry).toBe(false);
    },
  );

  it('throws DeepLError with the raw body when the error body is not JSON', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(400, 'plain text');

    await expect(makeDeeplClient(server).getUsage()).rejects.toThrow('Bad request, plain text');
  });

  it('throws DeepLError when the usage response is not valid JSON', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(200, 'not json');

    await expect(makeDeeplClient(server).getUsage()).rejects.toThrow(/Error parsing response JSON/);
  });
});

describe('DeepLError', () => {
  it('has no own property for an unset optional field', () => {
    const error = new deepl.DeepLError('m');
    expect(Object.hasOwn(error, 'httpStatusCode')).toBe(false);
  });
});
