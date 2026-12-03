import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { fakeServer } from '../helpers/fake-server.ts';

/** A fake server whose fetch records the proxy each request was given. */
function proxyRecordingServer() {
  const server = fakeServer();
  const proxies: unknown[] = [];
  const fetch = ((input: RequestInfo | URL, init?: RequestInit & { proxy?: unknown }) => {
    proxies.push(init?.proxy);
    return server.fetch(input, init);
  }) as typeof globalThis.fetch;
  return { server, fetch, proxies };
}

describe('proxy option', () => {
  it.each([
    ['proxy.example.com:3128'],
    ['socks5://user:secret@127.0.0.1:1080'],
    ['ftp://user:secret@proxy.example.com:21'],
    ['http://user:secret@'],
  ])('throws ArgumentError for proxy %p without the value in the message', (proxy) => {
    let error: unknown;
    try {
      makeDeeplClient(fakeServer(), { proxy });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(deepl.ArgumentError);
    expect((error as Error).message).not.toContain('secret');
    expect((error as deepl.DeepLError).error).toBeUndefined();
  });

  it('passes a proxy URL to fetch on Bun, for API and storage requests', async () => {
    const { server, fetch, proxies } = proxyRecordingServer();
    server.on('GET', '/v2/usage').reply(200, { character_count: 1, character_limit: 2 });
    server.on('PUT', '/upload').reply(200);
    const client = makeDeeplClient(server, {
      fetch,
      proxy: 'http://user:secret@proxy.example.com:3128',
    });

    await client.getUsage();
    await client.uploadTranslationMemoryFile('https://storage.example/upload', new Uint8Array([1]));

    expect(proxies).toEqual([
      'http://user:secret@proxy.example.com:3128',
      'http://user:secret@proxy.example.com:3128',
    ]);
  });

  it.each<[deepl.ProxyConfig, string]>([
    [{ host: 'proxy.example.com', port: 3128 }, 'http://proxy.example.com:3128'],
    [
      {
        protocol: 'https',
        host: 'proxy.example.com',
        port: 8443,
        auth: { username: 'u', password: 'p@ss:word' },
      },
      'https://u:p%40ss%3Aword@proxy.example.com:8443',
    ],
  ])('passes a ProxyConfig to fetch as a URL', async (proxy, url) => {
    const { server, fetch, proxies } = proxyRecordingServer();
    server.on('GET', '/v2/usage').reply(200, { character_count: 1, character_limit: 2 });

    await makeDeeplClient(server, { fetch, proxy }).getUsage();

    expect(proxies).toEqual([url]);
  });

  it('passes no proxy to fetch without the option', async () => {
    const { server, fetch, proxies } = proxyRecordingServer();
    server.on('GET', '/v2/usage').reply(200, { character_count: 1, character_limit: 2 });

    await makeDeeplClient(server, { fetch }).getUsage();

    expect(proxies).toEqual([undefined]);
  });
});
