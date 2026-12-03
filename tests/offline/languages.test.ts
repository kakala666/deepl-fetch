import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { fakeServer } from '../helpers/fake-server.ts';

const languages = [
  {
    lang: 'en',
    name: 'English',
    usable_as_source: true,
    usable_as_target: false,
    status: 'stable',
  },
  {
    lang: 'de',
    name: 'German',
    usable_as_source: true,
    usable_as_target: true,
    status: 'stable',
    features: { formality: { status: 'stable' } },
  },
  {
    lang: 'tr',
    name: 'Turkish',
    usable_as_source: false,
    usable_as_target: true,
    status: 'stable',
    features: {},
  },
];

describe('DeepLClient.getSourceLanguages', () => {
  it('sends resource=translate_text and parses the source languages', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/languages').reply(200, languages);

    const result = await makeDeeplClient(server).getSourceLanguages();

    expect(server.requests[0]?.url.search).toBe('?resource=translate_text');
    expect(result).toEqual([
      { code: 'en', name: 'English' },
      { code: 'de', name: 'German' },
    ]);
  });
});

describe('DeepLClient.getTargetLanguages', () => {
  it('sends resource=translate_text and parses the target languages and formality support', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/languages').reply(200, languages);

    const result = await makeDeeplClient(server).getTargetLanguages();

    expect(server.requests[0]?.url.search).toBe('?resource=translate_text');
    expect(result).toEqual([
      { code: 'de', name: 'German', supportsFormality: true },
      { code: 'tr', name: 'Turkish', supportsFormality: false },
    ]);
  });

  it('standardizes the casing of regional language codes', async () => {
    const server = fakeServer();
    server
      .on('GET', '/v3/languages')
      .reply(200, [
        {
          lang: 'EN-us',
          name: 'English (American)',
          usable_as_source: false,
          usable_as_target: true,
        },
      ]);

    const result = await makeDeeplClient(server).getTargetLanguages();

    expect(result[0]?.code).toBe('en-US');
  });
});

describe('DeepLClient.getGlossaryLanguagePairs', () => {
  it('sends resource=glossary and parses the pairs of different languages', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/languages').reply(200, languages);

    const result = await makeDeeplClient(server).getGlossaryLanguagePairs();

    expect(server.requests[0]?.url.search).toBe('?resource=glossary');
    expect(result).toEqual([
      { sourceLang: 'en', targetLang: 'de' },
      { sourceLang: 'en', targetLang: 'tr' },
      { sourceLang: 'de', targetLang: 'tr' },
    ]);
  });
});

describe('DeepLClient.getLanguagesForResource', () => {
  it('sends the resource and one include parameter per value', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/languages').reply(200, [
      {
        lang: 'de',
        name: 'German',
        usable_as_source: true,
        usable_as_target: false,
        status: 'beta',
        features: { glossary: { status: 'stable' } },
      },
    ]);

    const result = await makeDeeplClient(server).getLanguagesForResource('glossary', {
      include: ['beta', 'external'],
    });

    expect(server.requests[0]?.url.search).toBe('?resource=glossary&include=beta&include=external');
    expect(result).toEqual([
      {
        code: 'de',
        name: 'German',
        status: 'beta',
        usableAsSource: true,
        usableAsTarget: false,
        features: { glossary: { status: 'stable' } },
      },
    ]);
  });

  it('sends no include parameter by default', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/languages').reply(200, []);

    await makeDeeplClient(server).getLanguagesForResource('write');

    expect(server.requests[0]?.url.search).toBe('?resource=write');
  });

  it('sends a resource and include values outside the listed ones unchanged', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/languages').reply(200, []);

    await makeDeeplClient(server).getLanguagesForResource('new_resource', {
      include: ['new_include'],
    });

    expect(server.requests[0]?.url.search).toBe('?resource=new_resource&include=new_include');
  });

  it('throws ArgumentError when the resource is empty', async () => {
    await expect(
      makeDeeplClient(fakeServer()).getLanguagesForResource('' as deepl.LanguageResourceName),
    ).rejects.toThrow(deepl.ArgumentError);
  });
});

describe('DeepLClient.getLanguageResources', () => {
  it('parses the resources and their features', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/languages/resources').reply(200, [
      {
        name: 'translate_text',
        features: [
          { name: 'glossary', needs_source_support: true, needs_target_support: true },
          { name: 'formality', needs_target_support: true },
        ],
      },
    ]);

    const result = await makeDeeplClient(server).getLanguageResources();

    expect(result).toEqual([
      {
        name: 'translate_text',
        features: {
          glossary: { name: 'glossary', needsSourceSupport: true, needsTargetSupport: true },
          formality: { name: 'formality', needsSourceSupport: false, needsTargetSupport: true },
        },
      },
    ]);
  });
});
