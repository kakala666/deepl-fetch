// Smoke test of the built package on Node.js: loads it by its package name, through the
// "exports" of package.json, and runs a few calls against an in-process fetch.
// Run with: bun run build && node tests/runtime/node-smoke.mjs

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const deepl = await import('deepl-fetch');
const files = await import('deepl-fetch/fs');

/** A fetch answering by request path, recording each request. */
function fakeFetch(routes) {
  const requests = [];
  const fetch = async (input, init) => {
    const request = new Request(input, init);
    requests.push(request);
    const route = routes[`${request.method} ${new URL(request.url).pathname}`];
    if (!route) throw new Error(`unexpected request ${request.method} ${request.url}`);
    const [status, body] = route;
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  };
  return { fetch, requests };
}

test('translates text through the injected fetch, with a Node.js User-Agent', async () => {
  const { fetch, requests } = fakeFetch({
    'POST /v2/translate': [
      200,
      { translations: [{ detected_source_language: 'EN', text: 'Hallo', billed_characters: 5 }] },
    ],
  });
  const client = new deepl.DeepLClient('k', { fetch });

  const result = await client.translateText('Hello', null, 'de');

  assert.deepEqual(result, {
    text: 'Hallo',
    detectedSourceLang: 'en',
    billedCharacters: 5,
    modelTypeUsed: undefined,
    tagHandlingVersion: undefined,
  });
  assert.match(requests[0].headers.get('user-agent'), /^deepl-fetch\/\S+ \(.+\) node\//);
});

test('maps error statuses to the error classes', async () => {
  const { fetch } = fakeFetch({ 'GET /v2/usage': [456, { message: 'quota' }] });

  await assert.rejects(new deepl.DeepLClient('k', { fetch }).getUsage(), deepl.QuotaExceededError);
});

test('keeps unset optional error fields off the error object', () => {
  const error = new deepl.DeepLError('m');
  assert.equal(Object.hasOwn(error, 'httpStatusCode'), false);
  assert.equal(Object.hasOwn(error, 'error'), false);
});

test('explains the alternatives to the proxy option on Node.js', () => {
  assert.throws(
    () => new deepl.DeepLClient('k', { proxy: 'http://proxy.example.com:3128' }),
    (error) => error instanceof deepl.ArgumentError && /NODE_USE_ENV_PROXY/.test(error.message),
  );
});

test('deepl-fetch/fs translates a document between file paths with node:fs', async () => {
  const { fetch } = fakeFetch({
    'POST /v2/document': [200, { document_id: 'd', document_key: 'k' }],
    'POST /v2/document/d': [200, { status: 'done' }],
    'POST /v2/document/d/result': [200, 'Hallo'],
  });
  const dir = mkdtempSync(join(tmpdir(), 'deepl-fetch-smoke-'));
  writeFileSync(join(dir, 'in.txt'), 'Hello');

  await files.translateDocument(
    new deepl.DeepLClient('k', { fetch }),
    join(dir, 'in.txt'),
    join(dir, 'out.txt'),
    null,
    'de',
  );

  assert.equal(readFileSync(join(dir, 'out.txt'), 'utf8'), 'Hallo');
});
