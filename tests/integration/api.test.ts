import { afterAll, describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { collectingStream } from '../helpers/streams.ts';

// Runs against a DeepL API when DEEPL_AUTH_KEY is set: the real API, or deepl-mock with
// DEEPL_SERVER_URL=http://localhost:3000. Skipped otherwise.
//
//   DEEPL_AUTH_KEY=mock-auth-key DEEPL_SERVER_URL=http://localhost:3000 bun test tests/integration

const authKey = process.env.DEEPL_AUTH_KEY;
const serverUrl = process.env.DEEPL_SERVER_URL;

function client(): deepl.DeepLClient {
  return new deepl.DeepLClient(authKey ?? '', serverUrl ? { serverUrl } : {});
}

describe.skipIf(!authKey)('DeepL API integration', () => {
  const createdGlossaries: string[] = [];

  afterAll(async () => {
    for (const glossaryId of createdGlossaries) {
      await client()
        .deleteGlossary(glossaryId)
        .catch(() => {});
    }
  });

  it('reports the usage', async () => {
    const usage = await client().getUsage();

    expect(usage.toString()).toStartWith('Usage this billing period:');
  });

  it('lists the source and target languages', async () => {
    const [sources, targets] = await Promise.all([
      client().getSourceLanguages(),
      client().getTargetLanguages(),
    ]);

    expect(sources.some((language) => language.code === 'en')).toBe(true);
    expect(targets.some((language) => language.code === 'de')).toBe(true);
  });

  it('translates text', async () => {
    const result = await client().translateText('proton beam', 'en', 'de');

    expect(result.text.length).toBeGreaterThan(0);
    expect(result.detectedSourceLang).toBe('en');
  });

  it('translates several texts at once', async () => {
    const results = await client().translateText(['Hello', 'World'], null, 'de');

    expect(results).toHaveLength(2);
  });

  it('creates, reads and deletes a glossary', async () => {
    const entries = new deepl.GlossaryEntries({ entries: { artist: 'Maler' } });
    const glossary = await client().createGlossary('deepl-fetch test', 'en', 'de', entries);
    createdGlossaries.push(glossary.glossaryId);

    const fetched = await client().getGlossary(glossary.glossaryId);
    const fetchedEntries = await client().getGlossaryEntries(glossary);
    await client().deleteGlossary(glossary);

    expect(fetched.name).toBe('deepl-fetch test');
    expect(fetchedEntries.entries()).toEqual({ artist: 'Maler' });
    await expect(client().getGlossary(glossary.glossaryId)).rejects.toThrow(deepl.NotFoundError);
  });

  it('translates a document', async () => {
    const output = collectingStream();

    const status = await client().translateDocument(
      new File(['proton beam'], 'example.txt'),
      output.stream,
      'en',
      'de',
    );

    expect(status.done()).toBe(true);
    expect(output.text().length).toBeGreaterThan(0);
  });

  it('rejects an invalid auth key', async () => {
    const invalid = new deepl.DeepLClient('invalid', serverUrl ? { serverUrl } : {});

    await expect(invalid.getUsage()).rejects.toThrow(deepl.AuthorizationError);
  });
});
