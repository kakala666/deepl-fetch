import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { fakeServer } from '../helpers/fake-server.ts';

const usage = { character_count: 1, character_limit: 2 };

describe('DeepLClient constructor', () => {
  it('throws ArgumentError when the auth key is empty', () => {
    expect(() => new deepl.DeepLClient('')).toThrow(deepl.ArgumentError);
    expect(() => new deepl.DeepLClient('')).toThrow(/authKey.*empty/);
  });

  it('throws ArgumentError when the auth key is only whitespace', () => {
    expect(() => new deepl.DeepLClient(' \t\n')).toThrow(deepl.ArgumentError);
  });

  it('sends the auth key in the Authorization header', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(200, usage);

    await makeDeeplClient(server, { authKey: 'my-key' }).getUsage();

    expect(server.requests[0]?.headers.get('authorization')).toBe('DeepL-Auth-Key my-key');
  });

  it('trims the auth key', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(200, usage);

    await new deepl.DeepLClient(' my-key:fx\n', { fetch: server.fetch }).getUsage();

    expect(server.requests[0]?.url.origin).toBe('https://api-free.deepl.com');
    expect(server.requests[0]?.headers.get('authorization')).toBe('DeepL-Auth-Key my-key:fx');
  });

  it('exports isFreeAccountAuthKey', () => {
    expect(deepl.isFreeAccountAuthKey('my-key:fx')).toBe(true);
    expect(deepl.isFreeAccountAuthKey('my-key')).toBe(false);
  });

  it('sends requests to the API for free accounts when the auth key ends in :fx', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(200, usage);

    await new deepl.DeepLClient('my-key:fx', { fetch: server.fetch }).getUsage();

    expect(server.requests[0]?.url.origin).toBe('https://api-free.deepl.com');
  });

  it('sends requests to the API for paid accounts when the auth key does not end in :fx', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(200, usage);

    await new deepl.DeepLClient('my-key', { fetch: server.fetch }).getUsage();

    expect(server.requests[0]?.url.origin).toBe('https://api.deepl.com');
  });

  it('sends requests to serverUrl when it is set', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(200, usage);

    await makeDeeplClient(server, { serverUrl: 'https://example.test' }).getUsage();

    expect(server.requests[0]?.url.origin).toBe('https://example.test');
  });

  it('sends the configured headers with every request', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(200, usage);

    await makeDeeplClient(server, { headers: { 'X-Test': 'v' } }).getUsage();

    const headers = server.requests[0]?.headers;
    expect(headers?.get('x-test')).toBe('v');
    expect(headers?.get('authorization')).toStartWith('DeepL-Auth-Key');
  });

  it.each([['Authorization'], ['authorization'], ['AUTHORIZATION']])(
    'lets the headers option replace the %s header',
    async (name) => {
      const server = fakeServer();
      server.on('GET', '/v2/usage').reply(200, usage);

      await makeDeeplClient(server, { headers: { [name]: 'Bearer other' } }).getUsage();

      expect(server.requests[0]?.headers.get('authorization')).toBe('Bearer other');
    },
  );

  it.each([
    [''],
    ['api.deepl.com'],
    ['ftp://example.test'],
    ['http://'],
    ['ftp://user:secret@host'],
  ])('throws ArgumentError for serverUrl %p without the value in the message', (url) => {
    let error: unknown;
    try {
      makeDeeplClient(fakeServer(), { serverUrl: url });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(deepl.ArgumentError);
    expect((error as Error).message).not.toContain('secret');
  });

  it.each([[-1], [1.5], [Number.NaN]])('rejects maxRetries %p with ArgumentError', (maxRetries) => {
    expect(() => makeDeeplClient(fakeServer(), { maxRetries })).toThrow(deepl.ArgumentError);
  });
});
