import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { fakeServer } from '../helpers/fake-server.ts';

const rephrased = {
  improvements: [{ text: 'out', detected_source_language: 'DE', target_language: 'en-US' }],
};
const corrected = {
  improvements: [{ text: 'out', detected_source_language: 'DE', target_language: 'de' }],
};

/** Calls a write method against a fake endpoint and returns the JSON body it sent. */
async function sentBody(
  path: string,
  call: (client: deepl.DeepLClient) => Promise<unknown>,
  reply: object,
): Promise<unknown> {
  const server = fakeServer();
  server.on('POST', path).reply(200, reply);
  await call(makeDeeplClient(server));
  return server.requests[0]?.json();
}

describe('DeepLClient.rephraseText', () => {
  it('sends the text and parses the result', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/write/rephrase').reply(200, rephrased);

    const result = await makeDeeplClient(server).rephraseText('abc');

    expect(server.requests[0]?.headers.get('authorization')).toBe('DeepL-Auth-Key k');
    expect(server.requests[0]?.json()).toEqual({ text: ['abc'] });
    expect(result).toEqual({ text: 'out', detectedSourceLang: 'de', targetLang: 'en-US' });
  });

  it.each([[undefined], ['']])('sends no writing style or tone when they are %p', async (empty) => {
    const body = await sentBody(
      '/v2/write/rephrase',
      (c) => c.rephraseText('abc', null, { writingStyle: empty, tone: empty }),
      rephrased,
    );

    expect(body).toEqual({ text: ['abc'] });
  });

  it('sends the writing style, tone and extra body parameters of an options object', async () => {
    const body = await sentBody(
      '/v2/write/rephrase',
      (c) =>
        c.rephraseText('abc', 'en', {
          writingStyle: deepl.WritingStyle.BUSINESS,
          tone: deepl.WritingTone.CONFIDENT,
          extraBodyParameters: { extra: 'x' },
        }),
      rephrased,
    );

    expect(body).toEqual({
      text: ['abc'],
      target_lang: 'en',
      writing_style: 'business',
      tone: 'confident',
      extra: 'x',
    });
  });

  it('lets extra body parameters override built-in parameters', async () => {
    const body = await sentBody(
      '/v2/write/rephrase',
      (c) => c.rephraseText('abc', 'en', { extraBodyParameters: { target_lang: 'fr' } }),
      rephrased,
    );

    expect(body).toEqual({ text: ['abc'], target_lang: 'fr' });
  });

  it('sends every text of an array and returns an array of results', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/write/rephrase').reply(200, {
      improvements: [
        { text: 'A', detected_source_language: 'DE', target_language: 'de' },
        { text: 'B', detected_source_language: 'DE', target_language: 'de' },
      ],
    });

    const results = await makeDeeplClient(server).rephraseText(['a', 'b'], 'de');

    expect(server.requests[0]?.json()).toEqual({ text: ['a', 'b'], target_lang: 'de' });
    expect(results).toHaveLength(2);
  });

  it('throws ArgumentError when a text is empty', async () => {
    await expect(makeDeeplClient(fakeServer()).rephraseText('')).rejects.toThrow(
      deepl.ArgumentError,
    );
  });

  it('throws ArgumentError when targetLang is an empty string', async () => {
    await expect(makeDeeplClient(fakeServer()).rephraseText('abc', '')).rejects.toThrow(
      deepl.ArgumentError,
    );
  });

  it('throws DeepLError when the response has no improvement for a single text', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/write/rephrase').reply(200, { improvements: [] });

    await expect(makeDeeplClient(server).rephraseText('abc')).rejects.toThrow(deepl.DeepLError);
  });

  it('throws DeepLError when the response has fewer improvements than texts', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/write/rephrase').reply(200, rephrased);

    await expect(makeDeeplClient(server).rephraseText(['a', 'b'])).rejects.toThrow(
      /Expected 2 improvements/,
    );
  });
});

describe('DeepLClient.correctText', () => {
  it('sends the text and parses the result', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/write/correct').reply(200, corrected);

    const result = await makeDeeplClient(server).correctText('abc');

    expect(server.requests[0]?.json()).toEqual({ text: ['abc'] });
    expect(result).toEqual({ text: 'out', detectedSourceLang: 'de', targetLang: 'de' });
  });

  it('sends the target language', async () => {
    const body = await sentBody('/v2/write/correct', (c) => c.correctText('abc', 'de'), corrected);

    expect(body).toEqual({ text: ['abc'], target_lang: 'de' });
  });

  it('sends every text of an array and returns an array of results', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/write/correct').reply(200, {
      improvements: [
        { text: 'A', detected_source_language: 'DE', target_language: 'de' },
        { text: 'B', detected_source_language: 'DE', target_language: 'de' },
      ],
    });

    const results = await makeDeeplClient(server).correctText(['a', 'b']);

    expect(server.requests[0]?.json()).toEqual({ text: ['a', 'b'] });
    expect(results).toHaveLength(2);
  });

  it('throws ArgumentError when a text is empty', async () => {
    await expect(makeDeeplClient(fakeServer()).correctText('', 'de')).rejects.toThrow(
      deepl.ArgumentError,
    );
  });

  it('throws ArgumentError when targetLang is an empty string', async () => {
    await expect(makeDeeplClient(fakeServer()).correctText('abc', '')).rejects.toThrow(
      deepl.ArgumentError,
    );
  });

  it('sends the extraBodyParameters of the options last, overriding built-in parameters', async () => {
    const body = await sentBody(
      '/v2/write/correct',
      (c) => c.correctText('abc', 'de', { extraBodyParameters: { target_lang: 'fr', extra: 'x' } }),
      corrected,
    );

    expect(body).toEqual({ text: ['abc'], target_lang: 'fr', extra: 'x' });
  });

  it('throws DeepLError when the response has no improvement for a single text', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/write/correct').reply(200, { improvements: [] });

    await expect(makeDeeplClient(server).correctText('abc')).rejects.toThrow(deepl.DeepLError);
  });

  it('throws DeepLError when the response has fewer improvements than texts', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/write/correct').reply(200, corrected);

    await expect(makeDeeplClient(server).correctText(['a', 'b'])).rejects.toThrow(
      /Expected 2 improvements/,
    );
  });
});
