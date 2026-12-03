import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { type FakeServer, fakeServer } from '../helpers/fake-server.ts';

const glossaryReply = {
  glossary_id: 'g-1',
  name: 'my glossary',
  creation_time: '2021-08-03T14:16:18.329Z',
  dictionaries: [
    { source_lang: 'en', target_lang: 'de', entry_count: 2 },
    { source_lang: 'en', target_lang: 'fr', entry_count: 1 },
  ],
};

const parsedDictionaries = [
  { sourceLangCode: 'en', targetLangCode: 'de', entryCount: 2 },
  { sourceLangCode: 'en', targetLangCode: 'fr', entryCount: 1 },
];

const entries = new deepl.GlossaryEntries({ entries: { a: 'b' } });
const dictionary = { sourceLangCode: 'en', targetLangCode: 'de', entries };
const tsvDictionary = {
  source_lang: 'en',
  target_lang: 'de',
  entries: 'a\tb',
  entries_format: 'tsv',
};
const dictionaryInfoReply = { source_lang: 'en', target_lang: 'de', entry_count: 1 };

type Call = (client: deepl.DeepLClient) => Promise<unknown>;

/** Runs the call against a server answering `method path` and returns the request it sent. */
async function sent(
  method: Parameters<FakeServer['on']>[0],
  path: string,
  call: Call,
  reply: unknown = glossaryReply,
  status = 200,
) {
  const server = fakeServer();
  server.on(method, path).reply(status, reply);
  await call(makeDeeplClient(server));
  const request = server.requests[0];
  if (!request) throw new Error('no request sent');
  return request;
}

describe('DeepLClient.createMultilingualGlossary', () => {
  it('sends the name and every dictionary with TSV entries as JSON', async () => {
    const request = await sent(
      'POST',
      '/v3/glossaries',
      (c) =>
        c.createMultilingualGlossary('my glossary', [
          {
            sourceLangCode: 'en',
            targetLangCode: 'de',
            entries: new deepl.GlossaryEntries({ entries: { Apple: 'Apfel', Banana: 'Banane' } }),
          },
          {
            sourceLangCode: 'en',
            targetLangCode: 'fr',
            entries: new deepl.GlossaryEntries({ entries: { Apple: 'Pomme' } }),
          },
        ]),
      glossaryReply,
      201,
    );

    expect(request.headers.get('content-type')).toBe('application/json');
    expect(request.json()).toEqual({
      name: 'my glossary',
      dictionaries: [
        {
          source_lang: 'en',
          target_lang: 'de',
          entries: 'Apple\tApfel\nBanana\tBanane',
          entries_format: 'tsv',
        },
        { source_lang: 'en', target_lang: 'fr', entries: 'Apple\tPomme', entries_format: 'tsv' },
      ],
    });
  });

  it('sends terms trimmed of surrounding whitespace', async () => {
    const request = await sent('POST', '/v3/glossaries', (c) =>
      c.createMultilingualGlossary('n', [
        {
          sourceLangCode: 'en',
          targetLangCode: 'de',
          entries: new deepl.GlossaryEntries({ entries: { ' Apple ': '\tApfel ' } }),
        },
      ]),
    );

    expect(request.json()).toEqual({
      name: 'n',
      dictionaries: [{ ...tsvDictionary, entries: 'Apple\tApfel' }],
    });
  });

  it('adds extra parameters last', async () => {
    const request = await sent('POST', '/v3/glossaries', (c) =>
      c.createMultilingualGlossary('n', [dictionary], {
        extraBodyParameters: { name: 'replaced' },
      }),
    );

    expect(request.json()).toEqual({ name: 'replaced', dictionaries: [tsvDictionary] });
  });
});

describe('DeepLClient.createMultilingualGlossaryFromCsv', () => {
  it('sends the CSV content with entries_format csv as JSON, and extra parameters', async () => {
    const csv = 'sourceEntry1,targetEntry1\n"source""Entry","target,Entry"';
    const server = fakeServer();
    server.on('POST', '/v3/glossaries').reply(201, glossaryReply);

    const glossary = await makeDeeplClient(server).createMultilingualGlossaryFromCsv(
      'my glossary',
      'en',
      'de',
      csv,
      { extraBodyParameters: { name_extra: 'x' } },
    );

    expect(server.requests[0]?.headers.get('content-type')).toBe('application/json');
    expect(server.requests[0]?.json()).toEqual({
      name: 'my glossary',
      dictionaries: [{ source_lang: 'en', target_lang: 'de', entries: csv, entries_format: 'csv' }],
      name_extra: 'x',
    });
    expect(glossary.glossaryId).toBe('g-1');
  });
});

describe('DeepLClient.getMultilingualGlossary', () => {
  it.each([
    ['a glossary ID', 'g-1'],
    ['a MultilingualGlossaryInfo', { glossaryId: 'g-1' } as deepl.MultilingualGlossaryInfo],
  ])('requests the glossary for %s and parses its dictionaries', async (_, glossary) => {
    const server = fakeServer();
    server.on('GET', '/v3/glossaries/g-1').reply(200, glossaryReply);

    const result = await makeDeeplClient(server).getMultilingualGlossary(glossary);

    expect(result).toEqual({
      glossaryId: 'g-1',
      name: 'my glossary',
      creationTime: new Date('2021-08-03T14:16:18.329Z'),
      dictionaries: parsedDictionaries,
    });
  });

  it('throws NotFoundError when the glossary does not exist', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/glossaries/g-1').reply(404, { message: 'not found' });

    const error = await makeDeeplClient(server)
      .getMultilingualGlossary('g-1')
      .catch((e) => e);

    expect(error.constructor).toBe(deepl.NotFoundError);
  });

  it('throws ArgumentError when the glossary ID is empty', async () => {
    await expect(makeDeeplClient(fakeServer()).getMultilingualGlossary('')).rejects.toThrow(
      deepl.ArgumentError,
    );
  });
});

describe('DeepLClient.listMultilingualGlossaries', () => {
  it('parses every glossary of the response', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/glossaries').reply(200, {
      glossaries: [glossaryReply, { ...glossaryReply, glossary_id: 'g-2', dictionaries: [] }],
    });

    const glossaries = await makeDeeplClient(server).listMultilingualGlossaries();

    expect(glossaries).toHaveLength(2);
    expect(glossaries[0]?.dictionaries).toEqual(parsedDictionaries);
    expect(glossaries[1]?.dictionaries).toEqual([]);
  });
});

describe('DeepLClient.getMultilingualGlossaryDictionaryEntries', () => {
  it.each([
    ['a glossary ID', 'g-1'],
    ['a MultilingualGlossaryInfo', { glossaryId: 'g-1' } as deepl.MultilingualGlossaryInfo],
  ])('sends the language pair as query for %s and parses the entries', async (_, glossary) => {
    const server = fakeServer();
    server.on('GET', '/v3/glossaries/g-1/entries').reply(200, {
      dictionaries: [
        {
          source_lang: 'en',
          target_lang: 'de',
          entries: 'Apple\tApfel\nBanana\tBanane',
          entries_format: 'tsv',
        },
      ],
    });

    const result = await makeDeeplClient(server).getMultilingualGlossaryDictionaryEntries(
      glossary,
      'en',
      'de',
    );

    expect(server.requests[0]?.url.search).toBe('?source_lang=en&target_lang=de');
    expect(result.sourceLangCode).toBe('en');
    expect(result.targetLangCode).toBe('de');
    expect(result.entries.entries()).toEqual({ Apple: 'Apfel', Banana: 'Banane' });
  });

  it('throws NotFoundError when the response has no dictionary', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/glossaries/g-1/entries').reply(200, { dictionaries: [] });

    const error = await makeDeeplClient(server)
      .getMultilingualGlossaryDictionaryEntries('g-1', 'en', 'de')
      .catch((e) => e);

    expect(error.constructor).toBe(deepl.NotFoundError);
  });
});

describe('DeepLClient.deleteMultilingualGlossary', () => {
  it.each([
    ['a glossary ID', 'g-1'],
    ['a MultilingualGlossaryInfo', { glossaryId: 'g-1' } as deepl.MultilingualGlossaryInfo],
  ])('sends DELETE for %s', async (_, glossary) => {
    const request = await sent(
      'DELETE',
      '/v3/glossaries/g-1',
      (c) => c.deleteMultilingualGlossary(glossary),
      '',
      204,
    );

    expect(request.method).toBe('DELETE');
  });

  it.each([
    ['an empty glossary ID', ''],
    ['a MultilingualGlossaryInfo without ID', {} as deepl.MultilingualGlossaryInfo],
    ['null', null as unknown as string],
  ])('throws ArgumentError for %s', async (_, glossary) => {
    await expect(
      makeDeeplClient(fakeServer()).deleteMultilingualGlossary(glossary),
    ).rejects.toThrow(deepl.ArgumentError);
  });
});

describe('DeepLClient.deleteMultilingualGlossaryDictionary', () => {
  it('sends DELETE with the language pair as query', async () => {
    const request = await sent(
      'DELETE',
      '/v3/glossaries/g-1/dictionaries',
      (c) => c.deleteMultilingualGlossaryDictionary('g-1', 'en', 'de'),
      '',
      204,
    );

    expect(request.url.search).toBe('?source_lang=en&target_lang=de');
  });

  it('encodes the language codes in the query', async () => {
    const request = await sent(
      'DELETE',
      '/v3/glossaries/g-1/dictionaries',
      (c) => c.deleteMultilingualGlossaryDictionary('g-1', 'en', 'de&x=1'),
      '',
      204,
    );

    expect(request.url.searchParams.get('target_lang')).toBe('de&x=1');
  });

  it('encodes a space in the query as %20', async () => {
    const request = await sent(
      'DELETE',
      '/v3/glossaries/g-1/dictionaries',
      (c) => c.deleteMultilingualGlossaryDictionary('g-1', 'e n', 'de'),
      '',
      204,
    );

    expect(request.url.search).toBe('?source_lang=e%20n&target_lang=de');
  });
});

describe('DeepLClient.replaceMultilingualGlossaryDictionary', () => {
  it('sends the dictionary as JSON with PUT and parses the dictionary info', async () => {
    const server = fakeServer();
    server.on('PUT', '/v3/glossaries/g-1/dictionaries').reply(200, dictionaryInfoReply);

    const result = await makeDeeplClient(server).replaceMultilingualGlossaryDictionary(
      'g-1',
      dictionary,
    );

    expect(server.requests[0]?.headers.get('content-type')).toBe('application/json');
    expect(server.requests[0]?.json()).toEqual(tsvDictionary);
    expect(result).toEqual({ sourceLangCode: 'en', targetLangCode: 'de', entryCount: 1 });
  });

  it('applies extra parameters last', async () => {
    const request = await sent(
      'PUT',
      '/v3/glossaries/g-1/dictionaries',
      (c) =>
        c.replaceMultilingualGlossaryDictionary('g-1', dictionary, {
          extraBodyParameters: { target_lang: 'fr' },
        }),
      dictionaryInfoReply,
    );

    expect(request.json()).toEqual({ ...tsvDictionary, target_lang: 'fr' });
  });

  it('throws ArgumentError before any request for a whitespace-only term', async () => {
    await expect(
      makeDeeplClient(fakeServer()).replaceMultilingualGlossaryDictionary('g-1', {
        sourceLangCode: 'en',
        targetLangCode: 'de',
        entries: new deepl.GlossaryEntries({ entries: { Apple: '   ' } }),
      }),
    ).rejects.toBeInstanceOf(deepl.ArgumentError);
  });
});

describe('DeepLClient.replaceMultilingualGlossaryDictionaryFromCsv', () => {
  it('sends the CSV dictionary as JSON with extra parameters', async () => {
    const server = fakeServer();
    server.on('PUT', '/v3/glossaries/g-1/dictionaries').reply(200, dictionaryInfoReply);

    const result = await makeDeeplClient(server).replaceMultilingualGlossaryDictionaryFromCsv(
      'g-1',
      'en',
      'de',
      'a,b',
      { extraBodyParameters: { extra: 'x' } },
    );

    expect(server.requests[0]?.json()).toEqual({
      source_lang: 'en',
      target_lang: 'de',
      entries: 'a,b',
      entries_format: 'csv',
      extra: 'x',
    });
    expect(result).toEqual({ sourceLangCode: 'en', targetLangCode: 'de', entryCount: 1 });
  });
});

describe('DeepLClient.updateMultilingualGlossary', () => {
  it('sends the name and dictionaries as JSON with PATCH and parses the glossary', async () => {
    const server = fakeServer();
    server.on('PATCH', '/v3/glossaries/g-1').reply(200, glossaryReply);

    const glossary = await makeDeeplClient(server).updateMultilingualGlossary(
      { glossaryId: 'g-1' } as deepl.MultilingualGlossaryInfo,
      { name: 'new name', dictionaries: [dictionary], extraBodyParameters: { extra: 'x' } },
    );

    expect(server.requests[0]?.headers.get('content-type')).toBe('application/json');
    expect(server.requests[0]?.json()).toEqual({
      name: 'new name',
      dictionaries: [tsvDictionary],
      extra: 'x',
    });
    expect(glossary.dictionaries).toEqual(parsedDictionaries);
  });

  it('sends an empty JSON object without options', async () => {
    const request = await sent('PATCH', '/v3/glossaries/g-1', (c) =>
      c.updateMultilingualGlossary('g-1'),
    );

    expect(request.json()).toEqual({});
  });

  it('throws ArgumentError when the glossary ID is empty', async () => {
    await expect(makeDeeplClient(fakeServer()).updateMultilingualGlossary('')).rejects.toThrow(
      deepl.ArgumentError,
    );
  });
});

describe('DeepLClient multilingual glossary convenience updates', () => {
  it('updateMultilingualGlossaryName sends the name with PATCH and extra parameters', async () => {
    const request = await sent('PATCH', '/v3/glossaries/g-1', (c) =>
      c.updateMultilingualGlossaryName('g-1', 'n', { extraBodyParameters: { extra: 'x' } }),
    );

    expect(request.json()).toEqual({ name: 'n', extra: 'x' });
  });

  it('updateMultilingualGlossaryDictionary sends the dictionary with PATCH', async () => {
    const request = await sent('PATCH', '/v3/glossaries/g-1', (c) =>
      c.updateMultilingualGlossaryDictionary('g-1', dictionary, {
        extraBodyParameters: { extra: 'x' },
      }),
    );

    expect(request.json()).toEqual({ dictionaries: [tsvDictionary], extra: 'x' });
  });

  it('updateMultilingualGlossaryDictionaryFromCsv sends the CSV dictionary with PATCH', async () => {
    const request = await sent('PATCH', '/v3/glossaries/g-1', (c) =>
      c.updateMultilingualGlossaryDictionaryFromCsv('g-1', 'en', 'de', 'a,b', {
        extraBodyParameters: { extra: 'x' },
      }),
    );

    expect(request.json()).toEqual({
      dictionaries: [
        { source_lang: 'en', target_lang: 'de', entries: 'a,b', entries_format: 'csv' },
      ],
      extra: 'x',
    });
  });
});

describe('multilingual glossary error statuses', () => {
  it.each<[string, Parameters<FakeServer['on']>[0], string, Call]>([
    [
      'createMultilingualGlossary',
      'POST',
      '/v3/glossaries',
      (c) => c.createMultilingualGlossary('n', [dictionary]),
    ],
    [
      'createMultilingualGlossaryFromCsv',
      'POST',
      '/v3/glossaries',
      (c) => c.createMultilingualGlossaryFromCsv('n', 'en', 'de', 'a,b'),
    ],
    ['listMultilingualGlossaries', 'GET', '/v3/glossaries', (c) => c.listMultilingualGlossaries()],
  ])('%s throws NotFoundError for a 404', async (_, method, path, call) => {
    const server = fakeServer();
    server.on(method, path).reply(404, { message: 'not found' });

    const error = (await call(makeDeeplClient(server)).catch((e) => e)) as Error;

    expect(error.constructor).toBe(deepl.NotFoundError);
  });
});

describe('multilingual glossary URL encoding', () => {
  const id = 'g/1?x';
  const path = '/v3/glossaries/g%2F1%3Fx';

  it.each<[string, Parameters<FakeServer['on']>[0], string, Call]>([
    ['get', 'GET', path, (c) => c.getMultilingualGlossary(id)],
    [
      'getDictionaryEntries',
      'GET',
      `${path}/entries`,
      (c) => c.getMultilingualGlossaryDictionaryEntries(id, 'en', 'de'),
    ],
    ['delete', 'DELETE', path, (c) => c.deleteMultilingualGlossary(id)],
    [
      'deleteDictionary',
      'DELETE',
      `${path}/dictionaries`,
      (c) => c.deleteMultilingualGlossaryDictionary(id, 'en', 'de'),
    ],
    [
      'replaceDictionary',
      'PUT',
      `${path}/dictionaries`,
      (c) => c.replaceMultilingualGlossaryDictionary(id, dictionary),
    ],
    [
      'replaceDictionaryFromCsv',
      'PUT',
      `${path}/dictionaries`,
      (c) => c.replaceMultilingualGlossaryDictionaryFromCsv(id, 'en', 'de', 'a,b'),
    ],
    ['update', 'PATCH', path, (c) => c.updateMultilingualGlossary(id)],
    ['updateName', 'PATCH', path, (c) => c.updateMultilingualGlossaryName(id, 'n')],
    [
      'updateDictionary',
      'PATCH',
      path,
      (c) => c.updateMultilingualGlossaryDictionary(id, dictionary),
    ],
    [
      'updateDictionaryFromCsv',
      'PATCH',
      path,
      (c) => c.updateMultilingualGlossaryDictionaryFromCsv(id, 'en', 'de', 'a,b'),
    ],
  ])('%s encodes the glossary ID in the path', async (_, method, expectedPath, call) => {
    const server = fakeServer();
    server.on(method, expectedPath).reply(404, { message: 'not found' });

    await expect(call(makeDeeplClient(server))).rejects.toThrow(deepl.NotFoundError);
    expect(server.pending()).toEqual([]);
  });
});

describe('multilingual glossary argument checks', () => {
  const emptyDict = { ...dictionary, entries: new deepl.GlossaryEntries() };
  const noId = {} as deepl.MultilingualGlossaryInfo;

  it.each<[string, Call]>([
    [
      'createMultilingualGlossary with an empty name',
      (c) => c.createMultilingualGlossary('', [dictionary]),
    ],
    [
      'createMultilingualGlossary without dictionaries',
      (c) => c.createMultilingualGlossary('n', []),
    ],
    [
      'createMultilingualGlossary with an empty dictionary',
      (c) => c.createMultilingualGlossary('n', [dictionary, emptyDict]),
    ],
    [
      'createMultilingualGlossaryFromCsv with empty CSV',
      (c) => c.createMultilingualGlossaryFromCsv('n', 'en', 'de', ''),
    ],
    [
      'getMultilingualGlossaryDictionaryEntries without ID',
      (c) => c.getMultilingualGlossaryDictionaryEntries(noId, 'en', 'de'),
    ],
    [
      'getMultilingualGlossaryDictionaryEntries with an empty ID',
      (c) => c.getMultilingualGlossaryDictionaryEntries('', 'en', 'de'),
    ],
    [
      'getMultilingualGlossaryDictionaryEntries with an empty source',
      (c) => c.getMultilingualGlossaryDictionaryEntries('g-1', '', 'de'),
    ],
    [
      'getMultilingualGlossaryDictionaryEntries with an empty target',
      (c) => c.getMultilingualGlossaryDictionaryEntries('g-1', 'en', ''),
    ],
    [
      'deleteMultilingualGlossaryDictionary without ID',
      (c) => c.deleteMultilingualGlossaryDictionary(noId, 'en', 'de'),
    ],
    [
      'deleteMultilingualGlossaryDictionary with an empty ID',
      (c) => c.deleteMultilingualGlossaryDictionary('', 'en', 'de'),
    ],
    [
      'deleteMultilingualGlossaryDictionary with an empty source',
      (c) => c.deleteMultilingualGlossaryDictionary('g-1', '', 'de'),
    ],
    [
      'deleteMultilingualGlossaryDictionary with an empty target',
      (c) => c.deleteMultilingualGlossaryDictionary('g-1', 'en', ''),
    ],
    [
      'replaceMultilingualGlossaryDictionary without ID',
      (c) => c.replaceMultilingualGlossaryDictionary(noId, dictionary),
    ],
    [
      'replaceMultilingualGlossaryDictionary with an empty ID',
      (c) => c.replaceMultilingualGlossaryDictionary('', dictionary),
    ],
    [
      'replaceMultilingualGlossaryDictionary with an empty dictionary',
      (c) => c.replaceMultilingualGlossaryDictionary('g-1', emptyDict),
    ],
    [
      'replaceMultilingualGlossaryDictionaryFromCsv without ID',
      (c) => c.replaceMultilingualGlossaryDictionaryFromCsv(noId, 'en', 'de', 'a,b'),
    ],
    [
      'replaceMultilingualGlossaryDictionaryFromCsv with empty CSV',
      (c) => c.replaceMultilingualGlossaryDictionaryFromCsv('g-1', 'en', 'de', ''),
    ],
    [
      'updateMultilingualGlossaryDictionary without ID',
      (c) => c.updateMultilingualGlossaryDictionary(noId, dictionary),
    ],
    [
      'updateMultilingualGlossaryDictionary with an empty ID',
      (c) => c.updateMultilingualGlossaryDictionary('', dictionary),
    ],
    [
      'updateMultilingualGlossaryDictionary with an empty dictionary',
      (c) => c.updateMultilingualGlossaryDictionary('g-1', emptyDict),
    ],
    [
      'updateMultilingualGlossaryDictionaryFromCsv without ID',
      (c) => c.updateMultilingualGlossaryDictionaryFromCsv(noId, 'en', 'de', 'a,b'),
    ],
    [
      'updateMultilingualGlossaryDictionaryFromCsv with an empty target',
      (c) => c.updateMultilingualGlossaryDictionaryFromCsv('g-1', 'en', '', 'a,b'),
    ],
    [
      'updateMultilingualGlossaryName without ID',
      (c) => c.updateMultilingualGlossaryName(noId, 'n'),
    ],
    [
      'updateMultilingualGlossaryName with an empty ID',
      (c) => c.updateMultilingualGlossaryName('', 'n'),
    ],
    [
      'updateMultilingualGlossaryName with an empty name',
      (c) => c.updateMultilingualGlossaryName('g-1', ''),
    ],
  ])('%s throws ArgumentError without a request', async (_, call) => {
    const server = fakeServer();

    await expect(call(makeDeeplClient(server))).rejects.toBeInstanceOf(deepl.ArgumentError);
    expect(server.requests).toHaveLength(0);
  });

  it.each<
    [
      string,
      (c: deepl.DeepLClient, d: deepl.MultilingualGlossaryDictionaryEntries) => Promise<unknown>,
    ]
  >([
    ['createMultilingualGlossary', (c, d) => c.createMultilingualGlossary('n', [d])],
    [
      'updateMultilingualGlossary',
      (c, d) => c.updateMultilingualGlossary('g-1', { dictionaries: [d] }),
    ],
    [
      'updateMultilingualGlossaryDictionary',
      (c, d) => c.updateMultilingualGlossaryDictionary('g-1', d),
    ],
    [
      'replaceMultilingualGlossaryDictionary',
      (c, d) => c.replaceMultilingualGlossaryDictionary('g-1', d),
    ],
  ])('%s throws ArgumentError for an empty dictionary language', async (_, call) => {
    for (const field of ['sourceLangCode', 'targetLangCode']) {
      const bad = { ...dictionary, [field]: '' };
      await expect(call(makeDeeplClient(fakeServer()), bad)).rejects.toBeInstanceOf(
        deepl.ArgumentError,
      );
    }
  });
});
