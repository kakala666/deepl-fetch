import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { fakeServer } from '../helpers/fake-server.ts';

const spokenTermsResponse = {
  spoken_terms_id: 'st-1',
  name: 'my terms',
  creation_time: '2026-10-23T17:15:53.434769Z',
  term_lists: [{ lang: 'en', entry_count: 1 }],
};

const expectedSpokenTerms = {
  spokenTermsId: 'st-1',
  name: 'my terms',
  creationTime: new Date('2026-10-23T17:15:53.434Z'),
  termLists: [{ lang: 'en', entryCount: 1 }],
};

describe('DeepLClient spoken terms', () => {
  it('joins entries with newlines in requests and splits them in responses', async () => {
    const server = fakeServer();
    server.on('POST', '/v3/spoken-terms').reply(201, {
      ...spokenTermsResponse,
      term_lists: [{ lang: 'en', entry_count: 2 }],
    });
    server.on('GET', '/v3/spoken-terms/st-1/entries').reply(200, { lang: 'en', entries: 'a\nb\n' });
    const client = makeDeeplClient(server);

    const spokenTerms = await client.createSpokenTerms('my terms', [
      { lang: 'en', entries: ['a', 'b'] },
    ]);
    const entries = await client.getSpokenTermsEntries(spokenTerms, 'en');

    expect(server.requests[0]?.json()).toEqual({
      name: 'my terms',
      term_lists: [{ lang: 'en', entries: 'a\nb' }],
    });
    expect(server.requests[1]?.url.search).toBe('?lang=en');
    expect(spokenTerms).toEqual({
      ...expectedSpokenTerms,
      termLists: [{ lang: 'en', entryCount: 2 }],
    });
    expect(entries).toEqual({ lang: 'en', entries: ['a', 'b'] });
  });

  it('sends terms trimmed', async () => {
    const server = fakeServer();
    server.on('PUT', '/v3/spoken-terms/st-1/term-lists').reply(200, { lang: 'en', entry_count: 2 });

    const termList = await makeDeeplClient(server).replaceSpokenTermsList('st-1', {
      lang: 'en',
      entries: [' a ', '\tb c\n'],
    });

    expect(server.requests[0]?.json()).toEqual({ lang: 'en', entries: 'a\nb c' });
    expect(termList).toEqual({ lang: 'en', entryCount: 2 });
  });

  it('rejects a whitespace-only term before sending a request', async () => {
    const server = fakeServer();
    const client = makeDeeplClient(server);

    const error = await client
      .updateSpokenTerms('st-1', { termLists: [{ lang: 'en', entries: ['a', '   '] }] })
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.ArgumentError);
    expect(error.message).toBe("'' is not a valid term.");
    expect(server.requests).toHaveLength(0);
  });

  it('rejects a term containing a newline before sending a request', async () => {
    const server = fakeServer();

    await expect(
      makeDeeplClient(server).createSpokenTerms('my terms', [{ lang: 'en', entries: ['a\nb'] }]),
    ).rejects.toBeInstanceOf(deepl.ArgumentError);
    expect(server.requests).toHaveLength(0);
  });

  it('sends an empty body when updateSpokenTerms() has no options', async () => {
    const server = fakeServer();
    server.on('PATCH', '/v3/spoken-terms/st-1').reply(200, spokenTermsResponse);

    await expect(makeDeeplClient(server).updateSpokenTerms('st-1')).resolves.toEqual(
      expectedSpokenTerms,
    );
    expect(server.requests[0]?.json()).toEqual({});
  });

  it('sends the name and term lists of updateSpokenTerms()', async () => {
    const server = fakeServer();
    server.on('PATCH', '/v3/spoken-terms/st-1').reply(200, spokenTermsResponse);

    await makeDeeplClient(server).updateSpokenTerms('st-1', {
      name: 'n',
      termLists: [{ lang: 'de', entries: ['x'] }],
    });

    expect(server.requests[0]?.json()).toEqual({
      name: 'n',
      term_lists: [{ lang: 'de', entries: 'x' }],
    });
  });

  it.each<[string, string, string, (c: deepl.DeepLClient) => Promise<unknown>, unknown]>([
    [
      'createSpokenTerms',
      'POST',
      '/v3/spoken-terms',
      (c) =>
        c.createSpokenTerms('my terms', [{ lang: 'en', entries: ['a'] }], {
          extraBodyParameters: { name: 'replaced', extra: 'x' },
        }),
      { name: 'replaced', term_lists: [{ lang: 'en', entries: 'a' }], extra: 'x' },
    ],
    [
      'updateSpokenTerms',
      'PATCH',
      '/v3/spoken-terms/st-1',
      (c) =>
        c.updateSpokenTerms('st-1', {
          name: 'my terms',
          extraBodyParameters: { name: 'replaced', extra: 'x' },
        }),
      { name: 'replaced', extra: 'x' },
    ],
    [
      'replaceSpokenTermsList',
      'PUT',
      '/v3/spoken-terms/st-1/term-lists',
      (c) =>
        c.replaceSpokenTermsList(
          'st-1',
          { lang: 'en', entries: ['a'] },
          { extraBodyParameters: { lang: 'de', extra: 'x' } },
        ),
      { lang: 'de', entries: 'a', extra: 'x' },
    ],
  ])('adds extraBodyParameters to the %s body last', async (_, method, path, call, body) => {
    const server = fakeServer();
    server
      .on(method as 'POST', path)
      .reply(200, method === 'PUT' ? { lang: 'de', entry_count: 1 } : spokenTermsResponse);

    await call(makeDeeplClient(server));

    expect(server.requests[0]?.json()).toEqual(body);
  });

  it('lists spoken terms collections', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/spoken-terms').reply(200, { spoken_terms: [spokenTermsResponse] });

    expect(await makeDeeplClient(server).listSpokenTerms()).toEqual([expectedSpokenTerms]);
  });

  it('lists no collections when the response has none', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/spoken-terms').reply(200, {});

    expect(await makeDeeplClient(server).listSpokenTerms()).toEqual([]);
  });

  it.each([
    ['an ID', 'st/1'],
    ['a SpokenTerms object', { spokenTermsId: 'st/1' } as deepl.SpokenTerms],
  ])('gets a collection by %s, with the ID encoded in the path', async (_, spokenTerms) => {
    const server = fakeServer();
    server.on('GET', '/v3/spoken-terms/st%2F1').reply(200, spokenTermsResponse);

    expect(await makeDeeplClient(server).getSpokenTerms(spokenTerms)).toEqual(expectedSpokenTerms);
  });

  it('deletes a collection', async () => {
    const server = fakeServer();
    server.on('DELETE', '/v3/spoken-terms/st-1').reply(204);

    await makeDeeplClient(server).deleteSpokenTerms('st-1');

    expect(server.pending()).toEqual([]);
  });

  it('deletes the term list of a language, given as query', async () => {
    const server = fakeServer();
    server.on('DELETE', '/v3/spoken-terms/st-1/term-lists').reply(204);

    await makeDeeplClient(server).deleteSpokenTermsList('st-1', 'en');

    expect(server.requests[0]?.url.search).toBe('?lang=en');
  });

  it.each<[string, (c: deepl.DeepLClient) => Promise<unknown>]>([
    ['createSpokenTerms', (c) => c.createSpokenTerms('n', [{ lang: '', entries: ['a'] }])],
    [
      'updateSpokenTerms',
      (c) => c.updateSpokenTerms('st-1', { termLists: [{ lang: '', entries: ['a'] }] }),
    ],
    [
      'replaceSpokenTermsList',
      (c) => c.replaceSpokenTermsList('st-1', { lang: '', entries: ['a'] }),
    ],
    ['getSpokenTermsEntries', (c) => c.getSpokenTermsEntries('st-1', '')],
    ['deleteSpokenTermsList', (c) => c.deleteSpokenTermsList('st-1', '')],
    ['getSpokenTerms with an empty ID', (c) => c.getSpokenTerms('')],
    ['deleteSpokenTerms without ID', (c) => c.deleteSpokenTerms({} as deepl.SpokenTerms)],
  ])('%s rejects an empty language or ID before sending a request', async (_, call) => {
    const server = fakeServer();

    await expect(call(makeDeeplClient(server))).rejects.toBeInstanceOf(deepl.ArgumentError);
    expect(server.requests).toHaveLength(0);
  });

  it('throws DeepLError for a malformed spoken terms response', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/spoken-terms/t-1').reply(200, 'null');

    await expect(makeDeeplClient(server).getSpokenTerms('t-1')).rejects.toThrow(
      /Error parsing response JSON/,
    );
  });
});
