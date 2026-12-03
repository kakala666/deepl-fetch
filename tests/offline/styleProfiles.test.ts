import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { fakeServer } from '../helpers/fake-server.ts';

const profileId = '3f1c9d0e-7a24-4b58-9c31-8f0e5d2a1b47';
const profilePath = `/v3/style_profiles/${profileId}`;

const profileReply = {
  style_profile_id: profileId,
  name: 'Legal, German',
  description: 'Contract wording for the German market.',
  industry: 'Legal',
  glossary_ids: ['4d0a2e1c-6b93-4f7a-8d15-2c6e9a3b7f81'],
  style_rule_ids: ['bd0a38f3-1831-440b-a8dd-2c702e2325ab'],
  translation_memory_ids: ['a74d88fb-ed2a-4943-a664-a4512398b994'],
  glossary_priority_order_enabled: true,
  creation_time: '2026-04-01T16:34:25.223Z',
  updated_time: '2026-08-06T09:12:44.108Z',
};

const profile: deepl.StyleProfile = {
  styleProfileId: profileId,
  name: 'Legal, German',
  description: 'Contract wording for the German market.',
  industry: 'Legal',
  glossaryIds: ['4d0a2e1c-6b93-4f7a-8d15-2c6e9a3b7f81'],
  styleRuleIds: ['bd0a38f3-1831-440b-a8dd-2c702e2325ab'],
  translationMemoryIds: ['a74d88fb-ed2a-4943-a664-a4512398b994'],
  glossaryPriorityOrderEnabled: true,
  creationTime: new Date('2026-04-01T16:34:25.223Z'),
  updatedTime: new Date('2026-08-06T09:12:44.108Z'),
};

describe('DeepLClient.listStyleProfiles', () => {
  it('sends no query by default and parses every field', async () => {
    const server = fakeServer();
    server
      .on('GET', '/v3/style_profiles')
      .reply(200, { style_profiles: [profileReply], total_count: 1 });

    expect(await makeDeeplClient(server).listStyleProfiles()).toStrictEqual([profile]);
    expect(server.requests[0]?.url.search).toBe('');
  });

  it('sends page and page_size', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/style_profiles').reply(200, { style_profiles: [], total_count: 0 });

    expect(await makeDeeplClient(server).listStyleProfiles(2, 100)).toEqual([]);
    expect(server.requests[0]?.url.search).toBe('?page=2&page_size=100');
  });

  it.each([
    ['missing', { total_count: 0 }],
    ['not an array', { style_profiles: 'x' }],
  ])('returns an empty array when style_profiles is %s', async (_, reply) => {
    const server = fakeServer();
    server.on('GET', '/v3/style_profiles').reply(200, reply);

    expect(await makeDeeplClient(server).listStyleProfiles()).toEqual([]);
  });

  it('skips entries that are not objects', async () => {
    const server = fakeServer();
    server
      .on('GET', '/v3/style_profiles')
      .reply(200, { style_profiles: [null, 'x', [], profileReply] });

    expect(await makeDeeplClient(server).listStyleProfiles()).toStrictEqual([profile]);
  });
});

describe('DeepLClient.createStyleProfile', () => {
  it('sends only the name when no options are given', async () => {
    const server = fakeServer();
    server.on('POST', '/v3/style_profiles').reply(201, {
      style_profile_id: profileId,
      name: 'Minimal',
      glossary_ids: [],
      style_rule_ids: [],
      translation_memory_ids: [],
      glossary_priority_order_enabled: false,
      creation_time: '2026-10-26T16:27:10.2982869Z',
      updated_time: '2026-10-26T16:27:10.2982869Z',
    });

    const created = await makeDeeplClient(server).createStyleProfile('Minimal');

    expect(server.requests[0]?.json()).toStrictEqual({ name: 'Minimal' });
    expect(created).toStrictEqual({
      styleProfileId: profileId,
      name: 'Minimal',
      description: undefined,
      industry: undefined,
      glossaryIds: [],
      styleRuleIds: [],
      translationMemoryIds: [],
      glossaryPriorityOrderEnabled: false,
      creationTime: new Date('2026-10-26T16:27:10.298Z'),
      updatedTime: new Date('2026-10-26T16:27:10.298Z'),
    });
  });

  it('sends every option with arrays in order and the boolean as JSON true', async () => {
    const server = fakeServer();
    server.on('POST', '/v3/style_profiles').reply(201, profileReply);

    await makeDeeplClient(server).createStyleProfile('Legal, German', {
      description: 'Contract wording for the German market.',
      industry: 'Legal',
      glossaryIds: ['g-2', 'g-1'],
      styleRuleIds: ['s-1'],
      translationMemoryIds: ['t-1'],
      glossaryPriorityOrderEnabled: true,
    });

    expect(server.requests[0]?.json()).toStrictEqual({
      name: 'Legal, German',
      description: 'Contract wording for the German market.',
      industry: 'Legal',
      glossary_ids: ['g-2', 'g-1'],
      style_rule_ids: ['s-1'],
      translation_memory_ids: ['t-1'],
      glossary_priority_order_enabled: true,
    });
  });

  it('sends the IDs of linked objects given instead of IDs', async () => {
    const server = fakeServer();
    server.on('POST', '/v3/style_profiles').reply(201, profileReply);
    const created = new Date('2026-01-01T00:00:00Z');
    const glossary: deepl.GlossaryInfo = {
      glossaryId: 'g-1',
      name: 'v2',
      ready: true,
      sourceLang: 'en',
      targetLang: 'de',
      creationTime: created,
      entryCount: 1,
    };
    const multilingualGlossary: deepl.MultilingualGlossaryInfo = {
      glossaryId: 'g-2',
      name: 'v3',
      dictionaries: [],
      creationTime: created,
    };
    const styleRule: deepl.StyleRuleInfo = {
      styleId: 's-1',
      name: 'rules',
      creationTime: created,
      updatedTime: created,
      language: 'de',
      version: 1,
    };
    const translationMemory: deepl.TranslationMemoryInfo = {
      translationMemoryId: 't-1',
      name: 'tm',
      sourceLanguage: 'en',
      targetLanguages: ['de'],
      segmentCount: 0,
    };

    await makeDeeplClient(server).createStyleProfile('Refs', {
      glossaryIds: [multilingualGlossary, 'g-3', glossary],
      styleRuleIds: [styleRule, 's-2'],
      translationMemoryIds: ['t-2', translationMemory],
    });

    expect(server.requests[0]?.json()).toStrictEqual({
      name: 'Refs',
      glossary_ids: ['g-2', 'g-3', 'g-1'],
      style_rule_ids: ['s-1', 's-2'],
      translation_memory_ids: ['t-2', 't-1'],
    });
  });

  it('sends an empty translation memory ID as given', async () => {
    const server = fakeServer();
    server.on('POST', '/v3/style_profiles').reply(201, profileReply);

    await makeDeeplClient(server).createStyleProfile('Refs', { translationMemoryIds: [''] });

    expect(server.requests[0]?.json()).toStrictEqual({
      name: 'Refs',
      translation_memory_ids: [''],
    });
  });

  it('merges extraBodyParameters into the JSON body last', async () => {
    const server = fakeServer();
    server.on('POST', '/v3/style_profiles').reply(201, profileReply);

    await makeDeeplClient(server).createStyleProfile('Legal', {
      industry: 'Legal',
      extraBodyParameters: { industry: 'Finance', beta_flag: 'on' },
    });

    expect(server.requests[0]?.json()).toStrictEqual({
      name: 'Legal',
      industry: 'Finance',
      beta_flag: 'on',
    });
  });
});

describe('DeepLClient.getStyleProfile', () => {
  it('accepts an ID or a StyleProfile object and escapes the ID', async () => {
    const server = fakeServer();
    server.on('GET', profilePath).times(2).reply(200, profileReply);
    server.on('GET', '/v3/style_profiles/a%2Fb%20c').reply(200, profileReply);
    const client = makeDeeplClient(server);

    expect(await client.getStyleProfile(profileId)).toStrictEqual(profile);
    expect(await client.getStyleProfile(profile)).toStrictEqual(profile);
    await client.getStyleProfile('a/b c');
    expect(server.pending()).toEqual([]);
  });

  it('ignores unknown fields and treats missing description and industry as undefined', async () => {
    const { description: _d, industry: _i, ...withoutOptional } = profileReply;
    const server = fakeServer();
    server.on('GET', profilePath).reply(200, {
      ...withoutOptional,
      example_document_ids: ['e-1'],
      spoken_terms_ids: ['st-1'],
    });

    const fetched = await makeDeeplClient(server).getStyleProfile(profileId);

    expect(fetched).toStrictEqual({ ...profile, description: undefined, industry: undefined });
  });

  it('tolerates malformed or missing timestamps and non-string IDs', async () => {
    const { updated_time: _u, ...withoutUpdatedTime } = profileReply;
    const server = fakeServer();
    server.on('GET', profilePath).reply(200, {
      ...withoutUpdatedTime,
      creation_time: 'not a timestamp',
      glossary_ids: ['g-1', 42, null, 'g-2'],
      style_rule_ids: null,
      glossary_priority_order_enabled: 'yes',
    });

    const fetched = await makeDeeplClient(server).getStyleProfile(profileId);

    // The timestamps are required, so they are invalid Dates rather than undefined
    expect(fetched.creationTime.getTime()).toBeNaN();
    expect(fetched.updatedTime.getTime()).toBeNaN();
    expect(fetched).toStrictEqual({
      ...profile,
      creationTime: fetched.creationTime,
      updatedTime: fetched.updatedTime,
      glossaryIds: ['g-1', 'g-2'],
      styleRuleIds: [],
      glossaryPriorityOrderEnabled: false,
    });
  });

  it('maps 404 to NotFoundError', async () => {
    const server = fakeServer();
    server.on('GET', profilePath).reply(404, { message: 'Style profile not found' });

    const error = await makeDeeplClient(server)
      .getStyleProfile(profileId)
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.NotFoundError);
    expect(error.message).toBe('Not found, message: Style profile not found');
  });

  it('throws DeepLError for a null body', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/style_profiles/p-1').reply(200, 'null');

    await expect(makeDeeplClient(server).getStyleProfile('p-1')).rejects.toThrow(
      /Error parsing response JSON/,
    );
  });
});

describe('DeepLClient.updateStyleProfile', () => {
  it('sends only the set fields, keeping empty strings and arrays', async () => {
    const server = fakeServer();
    server.on('PATCH', profilePath).reply(200, profileReply);

    await makeDeeplClient(server).updateStyleProfile(profileId, {
      name: 'Renamed',
      description: '',
      styleRuleIds: [],
      glossaryPriorityOrderEnabled: false,
    });

    expect(server.requests[0]?.json()).toStrictEqual({
      name: 'Renamed',
      description: '',
      style_rule_ids: [],
      glossary_priority_order_enabled: false,
    });
  });

  it('sends the empty ID of a TranslationMemoryInfo as given', async () => {
    const server = fakeServer();
    server.on('PATCH', profilePath).reply(200, profileReply);

    await makeDeeplClient(server).updateStyleProfile(profileId, {
      translationMemoryIds: [
        {
          translationMemoryId: '',
          name: 'tm',
          sourceLanguage: 'en',
          targetLanguages: ['de'],
          segmentCount: 0,
        },
      ],
    });

    expect(server.requests[0]?.json()).toStrictEqual({ translation_memory_ids: [''] });
  });

  it('sends an empty object when nothing is set or options are omitted', async () => {
    const server = fakeServer();
    server.on('PATCH', profilePath).times(2).reply(200, profileReply);
    server.on('PATCH', '/v3/style_profiles/a%2Fb%20c').reply(200, profileReply);
    const client = makeDeeplClient(server);

    expect(await client.updateStyleProfile(profile, {})).toStrictEqual(profile);
    expect(await client.updateStyleProfile(profileId)).toStrictEqual(profile);
    await client.updateStyleProfile('a/b c', {});

    expect(server.requests.map((r) => r.json())).toStrictEqual([{}, {}, {}]);
  });

  it('merges extraBodyParameters into the JSON body last', async () => {
    const server = fakeServer();
    server.on('PATCH', profilePath).reply(200, profileReply);

    await makeDeeplClient(server).updateStyleProfile(profile, {
      name: 'Renamed',
      extraBodyParameters: { name: 'Override', beta_flag: 'on' },
    });

    expect(server.requests[0]?.json()).toStrictEqual({ name: 'Override', beta_flag: 'on' });
  });
});

describe('DeepLClient.deleteStyleProfile', () => {
  it('accepts an ID or a StyleProfile object and escapes the ID', async () => {
    const server = fakeServer();
    server.on('DELETE', profilePath).times(2).reply(204);
    server.on('DELETE', '/v3/style_profiles/a%2Fb%20c').reply(204);
    const client = makeDeeplClient(server);

    await client.deleteStyleProfile(profileId);
    await client.deleteStyleProfile(profile);
    await client.deleteStyleProfile('a/b c');

    expect(server.pending()).toEqual([]);
  });
});

describe('DeepLClient style profiles with an empty ID', () => {
  it.each<[string, (c: deepl.DeepLClient) => Promise<unknown>]>([
    ['getStyleProfile', (c) => c.getStyleProfile('')],
    ['updateStyleProfile', (c) => c.updateStyleProfile('', { name: 'x' })],
    ['deleteStyleProfile', (c) => c.deleteStyleProfile('')],
    [
      'getStyleProfile with an object',
      (c) => c.getStyleProfile({ ...profile, styleProfileId: '' }),
    ],
  ])('%s throws ArgumentError before sending a request', async (_, call) => {
    const server = fakeServer();

    await expect(call(makeDeeplClient(server))).rejects.toThrow(deepl.ArgumentError);
    expect(server.requests).toHaveLength(0);
  });
});
