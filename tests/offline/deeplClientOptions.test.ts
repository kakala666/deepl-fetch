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

  it.each([['https://example.test/prefix'], ['https://example.test/prefix/']])(
    'keeps the path prefix of serverUrl %p',
    async (url) => {
      const server = fakeServer();
      server.on('GET', '/prefix/v2/usage').reply(200, usage);

      await makeDeeplClient(server, { serverUrl: url }).getUsage();

      expect(server.requests[0]?.url.href).toBe('https://example.test/prefix/v2/usage');
    },
  );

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

  it("keeps the library's Content-Type when the headers option sets one", async () => {
    const server = fakeServer();
    server.on('POST', '/v2/translate').reply(200, {
      translations: [{ detected_source_language: 'EN', text: 'a' }],
    });

    await makeDeeplClient(server, { headers: { 'content-type': 'text/plain' } }).translateText(
      'a',
      null,
      'de',
    );

    expect(server.requests[0]?.headers.get('content-type')).toBe('application/json');
  });

  it('ignores the body and connection headers of the headers option', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(200, usage);

    await makeDeeplClient(server, {
      headers: { 'Content-Type': 'text/plain', 'Transfer-Encoding': 'chunked', 'X-Kept': '1' },
    }).getUsage();

    const headers = server.requests[0]?.headers;
    expect(headers?.get('content-type')).toBeNull();
    expect(headers?.get('transfer-encoding')).toBeNull();
    expect(headers?.get('x-kept')).toBe('1');
  });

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

const packageVersion: string = (await Bun.file('package.json').json()).version;

describe('DeepLClient User-Agent', () => {
  async function userAgentFor(options: deepl.DeepLClientOptions): Promise<string> {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(200, usage);
    await makeDeeplClient(server, options).getUsage();
    return server.requests[0]?.headers.get('user-agent') ?? '';
  }

  it('sends the library name and package version', async () => {
    expect(await userAgentFor({})).toStartWith(`deepl-fetch/${packageVersion}`);
  });

  it('sends the library version and platform info by default', async () => {
    const userAgent = await userAgentFor({});
    expect(userAgent).toContain('(');
    expect(userAgent).toContain(` bun/${Bun.version}`);
  });

  it('sends the platform info when sendPlatformInfo is true', async () => {
    expect(await userAgentFor({ sendPlatformInfo: true })).toContain(` bun/${Bun.version}`);
  });

  it('sends no platform info when sendPlatformInfo is false', async () => {
    expect(await userAgentFor({ sendPlatformInfo: false })).toBe(`deepl-fetch/${packageVersion}`);
  });

  it.each([[undefined], [true], [false]])(
    'appends appInfo when sendPlatformInfo is %s',
    async (sendPlatformInfo) => {
      const userAgent = await userAgentFor({
        sendPlatformInfo,
        appInfo: { appName: 'sampleCSApp', appVersion: '1.2.3' },
      });
      expect(userAgent).toEndWith(' sampleCSApp/1.2.3');
    },
  );

  it('lets the headers option replace the User-Agent', async () => {
    expect(await userAgentFor({ headers: { 'user-agent': 'mine/1' } })).toBe('mine/1');
  });
});
