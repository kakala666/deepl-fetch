import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { fakeServer } from '../helpers/fake-server.ts';

const translation = {
  translations: [{ detected_source_language: 'EN', text: 'out', billed_characters: 3 }],
};
const baseBody = { text: ['abc'], target_lang: 'de', show_billed_characters: true };

/** Calls translateText against a fake /v2/translate and returns the JSON body it sent. */
async function sentBody(
  call: (client: deepl.DeepLClient) => Promise<unknown>,
  reply: object = translation,
): Promise<unknown> {
  const server = fakeServer();
  server.on('POST', '/v2/translate').reply(200, reply);
  await call(makeDeeplClient(server));
  return server.requests[0]?.json();
}

/** Calls translateText against a fake /v2/translate and returns its result. */
async function resultFor(reply: object) {
  const server = fakeServer();
  server.on('POST', '/v2/translate').reply(200, reply);
  return makeDeeplClient(server).translateText('abc', null, 'de');
}

describe('DeepLClient.translateText', () => {
  it('sends the text, the target language and the billed characters flag as JSON', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/translate').reply(200, translation);

    await makeDeeplClient(server).translateText('abc', null, 'de');

    const request = server.requests[0];
    expect(request?.headers.get('authorization')).toBe('DeepL-Auth-Key k');
    expect(request?.headers.get('content-type')).toBe('application/json');
    expect(request?.json()).toEqual(baseBody);
  });

  it('accepts a target language held in a string variable', async () => {
    const targets: string[] = ['de-AT'];

    const body = await sentBody((c) => c.translateText('abc', null, targets[0] as string));

    expect(body).toEqual({ ...baseBody, target_lang: 'de-AT' });
  });

  it('parses the detected language, billed characters and model type', async () => {
    const result = await resultFor({
      translations: [
        {
          detected_source_language: 'PT',
          text: 'out',
          billed_characters: 7,
          model_type_used: 'quality_optimized',
        },
      ],
    });

    expect(result).toEqual({
      text: 'out',
      detectedSourceLang: 'pt',
      billedCharacters: 7,
      modelTypeUsed: 'quality_optimized',
    });
  });

  it('parses tag_handling_version, and leaves it undefined when it is not a string', async () => {
    const reply = (version: unknown) => ({
      translations: [
        {
          detected_source_language: 'EN',
          text: 'out',
          billed_characters: 3,
          tag_handling_version: version,
        },
      ],
    });

    expect((await resultFor(reply('v2'))).tagHandlingVersion).toBe('v2');
    expect((await resultFor(reply(2))).tagHandlingVersion).toBeUndefined();
  });

  it('sends every text of an array and parses one result per text', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/translate').reply(200, {
      translations: [
        { detected_source_language: 'EN', text: 'A', billed_characters: 1 },
        { detected_source_language: 'FR', text: 'B', billed_characters: 1 },
      ],
    });

    const results = await makeDeeplClient(server).translateText(['a', 'b'], null, 'de');

    expect(server.requests[0]?.json()).toEqual({ ...baseBody, text: ['a', 'b'] });
    expect(results.map((result) => result.detectedSourceLang)).toEqual(['en', 'fr']);
  });

  it('sends language codes in standard case', async () => {
    const body = await sentBody((c) =>
      c.translateText('abc', 'eN' as deepl.SourceLanguageCode, 'EN-us' as deepl.TargetLanguageCode),
    );

    expect(body).toEqual({ ...baseBody, source_lang: 'en', target_lang: 'en-US' });
  });

  it('sends no source_lang for an undefined source language, like null', async () => {
    const body = await sentBody((c) => c.translateText('abc', undefined as unknown as null, 'de'));

    expect(body).toEqual(baseBody);
  });

  it.each([
    ['less', 'less'],
    ['more', 'more'],
    ['prefer_less', 'prefer_less'],
    ['prefer_more', 'prefer_more'],
    ['default', 'default'],
    ['MORE', 'more'],
  ])('sends formality %s as %s', async (formality, sent) => {
    const body = await sentBody((c) => c.translateText('abc', null, 'de', { formality }));

    expect(body).toEqual({ ...baseBody, formality: sent });
  });

  it.each([
    ['off', '0'],
    ['nonewlines', 'nonewlines'],
    ['OFF', '0'],
    ['1', '1'],
    ['0', '0'],
  ])('sends splitSentences %s as %s', async (splitSentences, sent) => {
    const body = await sentBody((c) => c.translateText('abc', null, 'de', { splitSentences }));

    expect(body).toEqual({ ...baseBody, split_sentences: sent });
  });

  it('does not change the splitSentences value of the caller options', async () => {
    const options: deepl.TranslateTextOptions = { splitSentences: 'OFF' };

    await sentBody((c) => c.translateText('abc', null, 'de', options));

    expect(options.splitSentences).toBe('OFF');
  });

  it('sends enum option values that are not listed in their types', async () => {
    const body = await sentBody((c) =>
      c.translateText('abc', null, 'de', {
        formality: 'future_formality',
        splitSentences: 'future_mode',
        tagHandling: 'future_markup',
        tagHandlingVersion: 'v3',
        modelType: 'future_model',
      }),
    );

    expect(body).toEqual({
      ...baseBody,
      formality: 'future_formality',
      split_sentences: 'future_mode',
      tag_handling: 'future_markup',
      tag_handling_version: 'v3',
      model_type: 'future_model',
    });
  });

  it.each([[true], [false]])('sends preserveFormatting %s', async (preserveFormatting) => {
    const body = await sentBody((c) => c.translateText('abc', null, 'de', { preserveFormatting }));

    expect(body).toEqual({ ...baseBody, preserve_formatting: preserveFormatting });
  });

  it('sends the tag handling options', async () => {
    const body = await sentBody((c) =>
      c.translateText('abc', null, 'de', {
        tagHandling: 'xml',
        tagHandlingVersion: 'v2',
        outlineDetection: false,
        nonSplittingTags: 'span, em',
        splittingTags: ['title', 'par'],
        ignoreTags: ['raw', 'code'],
      }),
    );

    expect(body).toEqual({
      ...baseBody,
      tag_handling: 'xml',
      tag_handling_version: 'v2',
      outline_detection: false,
      non_splitting_tags: ['span', 'em'],
      splitting_tags: ['title', 'par'],
      ignore_tags: ['raw', 'code'],
    });
  });

  it('sends context and model type', async () => {
    const body = await sentBody((c) =>
      c.translateText('abc', null, 'de', { context: 'a knife', modelType: 'latency_optimized' }),
    );

    expect(body).toEqual({ ...baseBody, context: 'a knife', model_type: 'latency_optimized' });
  });

  it('sends custom_instructions as an array', async () => {
    const body = await sentBody((c) =>
      c.translateText('abc', null, 'de', { customInstructions: ['Be brief', 'Use "Sie"'] }),
    );

    expect(body).toEqual({ ...baseBody, custom_instructions: ['Be brief', 'Use "Sie"'] });
  });

  it('sends no custom_instructions parameter for an empty array', async () => {
    const body = await sentBody((c) =>
      c.translateText('abc', null, 'de', { customInstructions: [] }),
    );

    expect(body).toEqual(baseBody);
  });

  it('sends the style rule ID of a string and of a StyleRuleInfo', async () => {
    expect(
      await sentBody((c) => c.translateText('abc', null, 'de', { styleRule: 'style-1' })),
    ).toEqual({ ...baseBody, style_id: 'style-1' });
    expect(
      await sentBody((c) =>
        c.translateText('abc', null, 'de', {
          styleRule: { styleId: 'style-2' } as deepl.StyleRuleInfo,
        }),
      ),
    ).toEqual({ ...baseBody, style_id: 'style-2' });
  });

  it('sends the style profile ID of a string and of a StyleProfile', async () => {
    expect(
      await sentBody((c) => c.translateText('abc', null, 'de', { styleProfile: 'sp-1' })),
    ).toEqual({ ...baseBody, style_profile_id: 'sp-1' });
    expect(
      await sentBody((c) =>
        c.translateText('abc', null, 'de', {
          styleProfile: { styleProfileId: 'sp-2' } as deepl.StyleProfile,
        }),
      ),
    ).toEqual({ ...baseBody, style_profile_id: 'sp-2' });
  });

  it('throws for a styleProfile object without an ID', async () => {
    await expect(
      makeDeeplClient(fakeServer()).translateText('abc', null, 'de', {
        styleProfile: {} as deepl.StyleProfile,
      }),
    ).rejects.toThrow(deepl.DeepLError);
  });

  it('sends the translation memory ID and threshold', async () => {
    const body = await sentBody((c) =>
      c.translateText('abc', null, 'de', {
        translationMemory: { translationMemoryId: 'tm-1' } as deepl.TranslationMemoryInfo,
        translationMemoryThreshold: 80,
      }),
    );

    expect(body).toEqual({
      ...baseBody,
      translation_memory_id: 'tm-1',
      translation_memory_threshold: 80,
    });
  });

  it('sends the glossary ID of a glossary and of a glossary ID string', async () => {
    expect(
      await sentBody((c) =>
        c.translateText('abc', 'en', 'de', {
          glossary: { glossaryId: 'g-1' } as deepl.GlossaryInfo,
        }),
      ),
    ).toEqual({ ...baseBody, source_lang: 'en', glossary_id: 'g-1' });
    expect(await sentBody((c) => c.translateText('abc', 'en', 'de', { glossary: 'g-2' }))).toEqual({
      ...baseBody,
      source_lang: 'en',
      glossary_id: 'g-2',
    });
  });

  it('sends glossaryIds as an array', async () => {
    const body = await sentBody((c) =>
      c.translateText('abc', 'en', 'de', {
        glossaryIds: ['g-1', { glossaryId: 'g-2' } as deepl.GlossaryInfo],
      }),
    );

    expect(body).toEqual({ ...baseBody, source_lang: 'en', glossary_ids: ['g-1', 'g-2'] });
  });

  it('sends extraBodyParameters, which override standard parameters', async () => {
    const body = await sentBody((c) =>
      c.translateText('abc', null, 'de', {
        extraBodyParameters: { target_lang: 'fr', 'my-extra-parameter': 'v' },
      }),
    );

    expect(body).toEqual({ ...baseBody, target_lang: 'fr', 'my-extra-parameter': 'v' });
  });

  it('sends typed extraBodyParameters with their JSON types', async () => {
    const body = await sentBody((c) =>
      c.translateText('abc', null, 'de', {
        extraBodyParameters: {
          show_billed_characters: false,
          translation_memory_id: 'tm-1',
          translation_memory_threshold: 80,
          beta_tags: ['a', 'b'],
        },
      }),
    );

    expect(body).toEqual({
      ...baseBody,
      show_billed_characters: false,
      translation_memory_id: 'tm-1',
      translation_memory_threshold: 80,
      beta_tags: ['a', 'b'],
    });
  });

  it('sends a null extraBodyParameters value as JSON null and ignores undefined', async () => {
    const body = await sentBody((c) =>
      c.translateText('abc', 'en', 'de', {
        extraBodyParameters: { show_billed_characters: null, source_lang: undefined },
      }),
    );

    expect(body).toEqual({
      text: ['abc'],
      target_lang: 'de',
      source_lang: 'en',
      show_billed_characters: null,
    });
  });

  it('sends extraBodyParameters once, replacing parameters the SDK sets after the languages', async () => {
    const body = await sentBody((c) =>
      c.translateText('abc', null, 'de', {
        splitSentences: 'off',
        styleRule: 'style-1',
        extraBodyParameters: {
          text: 'replaced',
          show_billed_characters: '0',
          split_sentences: 'nonewlines',
          style_id: 'style-2',
        },
      }),
    );

    expect(body).toEqual({
      text: 'replaced',
      target_lang: 'de',
      show_billed_characters: '0',
      split_sentences: 'nonewlines',
      style_id: 'style-2',
    });
  });

  it.each([[''], [['']], [['ok', '']]])(
    'throws ArgumentError when a text is empty: %p',
    async (texts) => {
      const error = await makeDeeplClient(fakeServer())
        .translateText(texts as string, null, 'de')
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.ArgumentError);
      expect(error.message).toMatch(/texts parameter/);
    },
  );

  it('throws ArgumentError when the target language is empty', async () => {
    await expect(
      makeDeeplClient(fakeServer()).translateText('abc', null, '' as deepl.TargetLanguageCode),
    ).rejects.toThrow(deepl.ArgumentError);
  });

  it('throws ArgumentError when glossary and glossaryIds are both set', async () => {
    await expect(
      makeDeeplClient(fakeServer()).translateText('abc', 'en', 'de', {
        glossary: 'g-1',
        glossaryIds: ['g-2'],
      }),
    ).rejects.toThrow(deepl.ArgumentError);
  });

  it('throws ArgumentError when more than 5 glossaryIds are set', async () => {
    await expect(
      makeDeeplClient(fakeServer()).translateText('abc', 'en', 'de', {
        glossaryIds: ['1', '2', '3', '4', '5', '6'],
      }),
    ).rejects.toThrow(deepl.ArgumentError);
  });

  it.each([
    ['glossary', { glossary: null }],
    ['glossaryIds', { glossaryIds: null }],
    ['styleRule', { styleRule: null }],
    ['styleProfile', { styleProfile: null }],
    ['translationMemory', { translationMemory: null }],
  ])('treats a null %s as unset', async (_, options) => {
    const body = await sentBody((c) =>
      c.translateText('abc', null, 'de', options as unknown as deepl.TranslateTextOptions),
    );

    expect(body).toEqual(baseBody);
  });

  it('throws ArgumentError for a null glossaryIds element', async () => {
    await expect(
      makeDeeplClient(fakeServer()).translateText('abc', null, 'de', {
        glossaryIds: ['g-1', null],
      } as unknown as deepl.TranslateTextOptions),
    ).rejects.toThrow(deepl.ArgumentError);
  });

  it.each([
    ['glossary', { glossary: 'g-1' }, { glossary_id: 'g-1' }],
    ['glossaryIds', { glossaryIds: ['g-1'] }, { glossary_ids: ['g-1'] }],
  ])('sends %s without a source language', async (_, options, glossaryParam) => {
    const body = await sentBody((c) => c.translateText('abc', null, 'de', options));

    expect(body).toEqual({ ...baseBody, ...glossaryParam });
  });

  it('throws ArgumentError when translationMemoryThreshold is set without a translation memory', async () => {
    await expect(
      makeDeeplClient(fakeServer()).translateText('abc', null, 'de', {
        translationMemoryThreshold: 80,
      }),
    ).rejects.toThrow(deepl.ArgumentError);
  });

  it.each([[-1], [101]])(
    'throws ArgumentError when translationMemoryThreshold is %i',
    async (translationMemoryThreshold) => {
      await expect(
        makeDeeplClient(fakeServer()).translateText('abc', null, 'de', {
          translationMemory: 'tm-1',
          translationMemoryThreshold,
        }),
      ).rejects.toThrow(deepl.ArgumentError);
    },
  );

  it('throws DeepLError when the response is not valid JSON', async () => {
    await expect(resultFor('not json' as unknown as object)).rejects.toThrow(
      /Error parsing response JSON/,
    );
  });
});
