import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { fakeServer } from '../helpers/fake-server.ts';

const glossaryReply = {
  glossary_id: 'g-1',
  name: 'my glossary',
  ready: true,
  source_lang: 'en',
  target_lang: 'de',
  creation_time: '2021-08-03T14:16:18.329Z',
  entry_count: 2,
};

describe('DeepLClient.createGlossary', () => {
  it('sends the name, base languages and TSV entries as JSON and parses the glossary', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/glossaries').reply(201, glossaryReply);

    const glossary = await makeDeeplClient(server).createGlossary(
      'my glossary',
      'EN-US' as deepl.LanguageCode,
      'de-DE' as deepl.LanguageCode,
      new deepl.GlossaryEntries({ entries: { Apple: 'Apfel', Banana: 'Banane' } }),
    );

    const request = server.requests[0];
    expect(request?.headers.get('authorization')).toBe('DeepL-Auth-Key k');
    expect(request?.headers.get('content-type')).toBe('application/json');
    expect(request?.json()).toEqual({
      name: 'my glossary',
      source_lang: 'en',
      target_lang: 'de',
      entries_format: 'tsv',
      entries: 'Apple\tApfel\nBanana\tBanane',
    });
    expect(glossary).toEqual({
      glossaryId: 'g-1',
      name: 'my glossary',
      ready: true,
      sourceLang: 'en',
      targetLang: 'de',
      creationTime: new Date('2021-08-03T14:16:18.329Z'),
      entryCount: 2,
    });
  });

  it('throws ArgumentError when the name is empty', async () => {
    await expect(
      makeDeeplClient(fakeServer()).createGlossary(
        '',
        'en',
        'de',
        new deepl.GlossaryEntries({ entries: { a: 'b' } }),
      ),
    ).rejects.toThrow(deepl.ArgumentError);
  });

  it('throws ArgumentError when there are no entries', async () => {
    await expect(
      makeDeeplClient(fakeServer()).createGlossary('n', 'en', 'de', new deepl.GlossaryEntries()),
    ).rejects.toThrow(deepl.ArgumentError);
  });
});

describe('DeepLClient.createGlossaryWithCsv', () => {
  const csv = 'sourceEntry1,targetEntry1,en,de\n"source""Entry","target,Entry",en,de';

  it.each<[string, () => unknown]>([
    ['a Uint8Array', () => new TextEncoder().encode(csv)],
    ['a Buffer', () => Buffer.from(csv)],
    ['an ArrayBuffer', () => new TextEncoder().encode(csv).buffer],
    ['a Blob', () => new Blob([csv])],
    ['a ReadableStream', () => new Blob([csv]).stream()],
  ])('sends the CSV content of %s with entries_format csv', async (_, content) => {
    const server = fakeServer();
    server.on('POST', '/v2/glossaries').reply(201, glossaryReply);

    await makeDeeplClient(server).createGlossaryWithCsv(
      'my glossary',
      'en',
      'de',
      content() as deepl.BinaryInput,
    );

    expect(server.requests[0]?.json()).toEqual({
      name: 'my glossary',
      source_lang: 'en',
      target_lang: 'de',
      entries_format: 'csv',
      entries: csv,
    });
  });

  it('throws ArgumentError for a string, which deepl-node reads as a file path', async () => {
    const error = await makeDeeplClient(fakeServer())
      .createGlossaryWithCsv('n', 'en', 'de', 'glossary.csv' as unknown as deepl.BinaryInput)
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.ArgumentError);
    expect(error.message).toContain('deepl-fetch/fs');
  });
});

describe('DeepLClient.getGlossary', () => {
  it('sends GET for the glossary ID', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/glossaries/g-1').reply(200, glossaryReply);

    const glossary = await makeDeeplClient(server).getGlossary('g-1');

    expect(glossary.glossaryId).toBe('g-1');
  });

  it('throws NotFoundError when the glossary does not exist', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/glossaries/g-1').reply(404, { message: 'not found' });

    const error = await makeDeeplClient(server)
      .getGlossary('g-1')
      .catch((e) => e);

    expect(error.constructor).toBe(deepl.NotFoundError);
    expect(error.httpStatusCode).toBe(404);
  });
});

describe('DeepLClient.listGlossaries', () => {
  it('parses the glossaries of the response', async () => {
    const server = fakeServer();
    server
      .on('GET', '/v2/glossaries')
      .reply(200, { glossaries: [glossaryReply, { ...glossaryReply, glossary_id: 'g-2' }] });

    const glossaries = await makeDeeplClient(server).listGlossaries();

    expect(glossaries.map((g) => g.glossaryId)).toEqual(['g-1', 'g-2']);
  });
});

describe('DeepLClient.getGlossaryEntries', () => {
  it.each([
    ['a glossary ID', 'g-1'],
    ['a GlossaryInfo', { glossaryId: 'g-1' } as deepl.GlossaryInfo],
  ])('requests the entries of %s and parses the TSV response', async (_, glossary) => {
    const server = fakeServer();
    server.on('GET', '/v2/glossaries/g-1/entries').reply(200, 'Apple\tApfel\nBanana\tBanane\n');

    const entries = await makeDeeplClient(server).getGlossaryEntries(glossary);

    expect(entries.entries()).toEqual({ Apple: 'Apfel', Banana: 'Banane' });
  });
});

describe('DeepLClient.deleteGlossary', () => {
  it.each([
    ['a glossary ID', 'g-1'],
    ['a GlossaryInfo', { glossaryId: 'g-1' } as deepl.GlossaryInfo],
  ])('sends DELETE for %s', async (_, glossary) => {
    const server = fakeServer();
    server.on('DELETE', '/v2/glossaries/g-1').reply(204);

    await makeDeeplClient(server).deleteGlossary(glossary);

    expect(server.pending()).toEqual([]);
  });
});

describe('GlossaryEntries', () => {
  it('parses TSV, ignoring empty lines and accepting any line ending', () => {
    const entries = new deepl.GlossaryEntries({ tsv: 'a\tb\r\n\nc\td\re\tf' });

    expect(entries.entries()).toEqual({ a: 'b', c: 'd', e: 'f' });
  });

  it.each([
    ['a missing tab', 'a b', /Missing tab/],
    ['a duplicate tab', 'a\tb\tc', /Duplicate tab/],
    ['a duplicate source term', 'a\tb\na\tc', /Duplicate source term/],
  ])('throws DeepLError for TSV with %s', (_, tsv, message) => {
    expect(() => new deepl.GlossaryEntries({ tsv })).toThrow(message);
  });

  it('throws DeepLError when both entries and tsv are given', () => {
    expect(() => new deepl.GlossaryEntries({ entries: { a: 'b' }, tsv: 'a\tb' })).toThrow(
      deepl.DeepLError,
    );
  });

  it('adds entries, overwriting only when asked', () => {
    const entries = new deepl.GlossaryEntries();
    entries.add('a', 'b');

    expect(() => entries.add('a', 'c')).toThrow(/Duplicate source term/);
    entries.add('a', 'c', true);
    expect(entries.entries()).toEqual({ a: 'c' });
  });

  it('writes trimmed terms as TSV', () => {
    const entries = new deepl.GlossaryEntries({ entries: { ' a ': ' b ', c: 'd' } });

    expect(entries.toTsv()).toBe('a\tb\nc\td');
  });

  it.each([
    ['an empty term', ''],
    ['a C0 control character', 'a\u0001'],
    ['a C1 control character', 'a\u0085'],
    ['a line separator', 'a '],
  ])('rejects %s', (_, term) => {
    expect(() => deepl.GlossaryEntries.validateGlossaryTerm(term)).toThrow(deepl.ArgumentError);
  });
});
