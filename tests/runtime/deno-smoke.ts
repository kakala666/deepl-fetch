// Smoke test of the built package on Deno. Run with: deno test --allow-read --allow-net=proxy.example.com:3128 tests/runtime/deno-smoke.ts

import * as deepl from '../../dist/index.js';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const translation = {
  translations: [{ detected_source_language: 'EN', text: 'Hallo', billed_characters: 5 }],
};

Deno.test('translates text through the injected fetch, with a Deno User-Agent', async () => {
  const requests: Request[] = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push(new Request(input, init));
    return new Response(JSON.stringify(translation), { status: 200 });
  };
  const client = new deepl.DeepLClient('k', { fetch: fetch as typeof globalThis.fetch });

  const result = await client.translateText('Hello', null, 'de');

  assert(result.text === 'Hallo', `unexpected text ${result.text}`);
  const userAgent = requests[0]?.headers.get('user-agent') ?? '';
  assert(/ deno\//.test(userAgent), `unexpected User-Agent ${userAgent}`);
});

Deno.test('maps error statuses to the error classes', async () => {
  const fetch = async () => new Response('{"message":"quota"}', { status: 456 });
  const client = new deepl.DeepLClient('k', { fetch: fetch as typeof globalThis.fetch });

  const error = await client.getUsage().catch((e: unknown) => e);

  assert(error instanceof deepl.QuotaExceededError, `unexpected error ${error}`);
});

Deno.test('accepts the proxy option', () => {
  new deepl.DeepLClient('k', { proxy: 'http://proxy.example.com:3128' });
});
