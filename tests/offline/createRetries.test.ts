import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import {
  bunNetworkError,
  cutOffBodyResponse,
  fakeServer,
  nodeNetworkError,
} from '../helpers/fake-server.ts';

// Requests that create a resource are not safe to repeat: a retry after the server processed
// the first attempt would create a duplicate. They are retried only when the server cannot have
// processed them: an HTTP 429, or a request that was never sent.

const entries = new deepl.GlossaryEntries({ entries: { a: 'b' } });
const glossaryReply = {
  glossary_id: 'g-1',
  name: 'g',
  ready: true,
  source_lang: 'en',
  target_lang: 'de',
  creation_time: '2021-08-03T14:16:18.329Z',
  entry_count: 1,
};

const multilingualGlossaryReply = {
  glossary_id: 'g-1',
  name: 'g',
  creation_time: '2021-08-03T14:16:18.329Z',
  dictionaries: [],
};

const creates: [string, (client: deepl.DeepLClient) => Promise<unknown>, unknown][] = [
  ['/v2/glossaries', (c) => c.createGlossary('g', 'en', 'de', entries), glossaryReply],
  [
    '/v3/glossaries',
    (c) =>
      c.createMultilingualGlossary('g', [{ sourceLangCode: 'en', targetLangCode: 'de', entries }]),
    multilingualGlossaryReply,
  ],
  [
    '/v3/glossaries',
    (c) => c.createMultilingualGlossaryFromCsv('g', 'en', 'de', 'a,b'),
    multilingualGlossaryReply,
  ],
  [
    '/v2/document',
    (c) => c.translateDocumentUpload(new Uint8Array([120]), null, 'de', { filename: 'a.txt' }),
    { document_id: 'doc-id', document_key: 'doc-key' },
  ],
  [
    '/v3/spoken-terms',
    (c) => c.createSpokenTerms('s', [{ lang: 'en', entries: ['a'] }]),
    { spoken_terms_id: 's-1', name: 's', creation_time: '2026-10-23T17:15:53Z' },
  ],
  ['/v3/style_rules', (c) => c.createStyleRule('r', 'en'), { style_id: 's-1' }],
  ['/v3/style_profiles', (c) => c.createStyleProfile('p'), { style_profile_id: 'p-1' }],
  [
    '/v3/translation_memories/import',
    (c) => c.createTranslationMemoryImport('a.tmx', 1),
    { job_id: 'job-1', upload_url: 'https://storage.example/upload' },
  ],
  [
    '/v3/translation_memories/tm-1/export',
    (c) => c.createTranslationMemoryExport('tm-1'),
    { job_id: 'job-2' },
  ],
  [
    '/v3/style_rules/s-1/custom_instructions',
    (c) => c.createStyleRuleCustomInstruction('s-1', 'l', 'p'),
    { id: 'i-1', label: 'l', prompt: 'p' },
  ],
];

describe.each(creates)('POST %s', (path, create, reply) => {
  it('is not retried after a server error, and reports shouldRetry false', async () => {
    const server = fakeServer();
    server.on('POST', path).times(3).reply(500);

    const error = (await create(makeDeeplClient(server)).catch((e) => e)) as deepl.DeepLError;

    expect(error).toBeInstanceOf(deepl.DeepLError);
    expect(error.shouldRetry).toBe(false);
    expect(server.requests).toHaveLength(1);
  });

  it('is retried after HTTP 429', async () => {
    const server = fakeServer();
    server.on('POST', path).reply(429);
    server.on('POST', path).reply(200, reply);

    await create(makeDeeplClient(server));

    expect(server.requests).toHaveLength(2);
  });

  it.each([
    ['Bun', bunNetworkError],
    ['Node', nodeNetworkError],
  ])('is retried when the request was not sent (%s error shape)', async (_, networkError) => {
    const server = fakeServer();
    server.on('POST', path).throws(networkError('ECONNREFUSED'));
    server.on('POST', path).reply(200, reply);

    await create(makeDeeplClient(server));

    expect(server.requests).toHaveLength(2);
  });

  it('is not retried after a connection reset, and reports shouldRetry false', async () => {
    const server = fakeServer();
    server.on('POST', path).times(3).throws(bunNetworkError('ECONNRESET'));

    const error = (await create(makeDeeplClient(server)).catch((e) => e)) as deepl.DeepLError;

    expect(error).toBeInstanceOf(deepl.ConnectionError);
    expect(error.shouldRetry).toBe(false);
    expect(server.requests).toHaveLength(1);
  });

  it('is not retried when its response body is cut off, and reports shouldRetry true', async () => {
    const server = fakeServer();
    server.on('POST', path).times(3).replyWith(cutOffBodyResponse);

    const error = (await create(makeDeeplClient(server)).catch((e) => e)) as deepl.DeepLError;

    expect(error).toBeInstanceOf(deepl.ConnectionError);
    expect(error.shouldRetry).toBe(true);
    expect(server.requests).toHaveLength(1);
  });

  it('is not retried after a timeout, and reports shouldRetry false', async () => {
    const server = fakeServer();
    server.on('POST', path).times(3).hangs();

    const error = (await create(makeDeeplClient(server, { minTimeout: 100 })).catch(
      (e) => e,
    )) as deepl.DeepLError;

    expect(error).toBeInstanceOf(deepl.ConnectionError);
    expect(error.shouldRetry).toBe(false);
    expect(server.requests).toHaveLength(1);
  });
});
