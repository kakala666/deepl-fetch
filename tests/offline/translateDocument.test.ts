import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { cutOffBodyResponse, fakeServer } from '../helpers/fake-server.ts';
import { collectingStream } from '../helpers/streams.ts';
import { virtualClock } from '../helpers/virtual-clock.ts';

const handle = { documentId: 'doc-id', documentKey: 'doc-key' };
const handleReply = { document_id: handle.documentId, document_key: handle.documentKey };
const file = () => new TextEncoder().encode('Example file contents');

/** Uploads against a fake /v2/document and returns the multipart body it sent. */
async function uploadedBody(
  options: deepl.DocumentTranslateOptions,
  sourceLang: string | null = null,
): Promise<string> {
  const server = fakeServer();
  server.on('POST', '/v2/document').reply(200, handleReply);
  await makeDeeplClient(server).translateDocumentUpload(file(), sourceLang, 'de', options);
  return server.requests[0]?.body ?? '';
}

const part = (name: string, value: string) => `name="${name}"\r\n\r\n${value}\r\n`;

describe('DeepLClient.translateDocumentUpload', () => {
  it('sends the file and the language options as multipart parts and parses the handle', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document').reply(200, handleReply);

    const result = await makeDeeplClient(server).translateDocumentUpload(file(), 'en', 'de', {
      filename: 'example.txt',
      formality: 'more',
      glossary: 'g-1',
      styleRule: 'style-1',
      translationMemory: 'tm-1',
      translationMemoryThreshold: 80,
      outputFormat: 'docx',
      enableWatermark: true,
      extraBodyParameters: { 'my-extra-parameter': 'my-extra-value' },
    });

    const request = server.requests[0];
    expect(request?.headers.get('content-type')).toStartWith('multipart/form-data; boundary=');
    const body = request?.body ?? '';
    expect(body).toContain('name="file"; filename="example.txt"');
    expect(body).toContain('Example file contents');
    for (const [name, value] of [
      ['source_lang', 'en'],
      ['target_lang', 'de'],
      ['formality', 'more'],
      ['glossary_id', 'g-1'],
      ['style_id', 'style-1'],
      ['translation_memory_id', 'tm-1'],
      ['translation_memory_threshold', '80'],
      ['output_format', 'docx'],
      ['enable_watermark', 'true'],
      ['my-extra-parameter', 'my-extra-value'],
    ] as const) {
      expect(body).toContain(part(name, value));
    }
    expect(result).toEqual(handle);
  });

  it.each<[string, () => deepl.BinaryInput]>([
    ['a Blob', () => new Blob(['Example file contents'])],
    ['an ArrayBuffer', () => file().buffer],
    ['a ReadableStream', () => new Blob(['Example file contents']).stream()],
  ])('accepts the file content as %s', async (_, input) => {
    const server = fakeServer();
    server.on('POST', '/v2/document').reply(200, handleReply);

    await makeDeeplClient(server).translateDocumentUpload(input(), null, 'de', {
      filename: 'example.txt',
    });

    expect(server.requests[0]?.body).toContain('Example file contents');
  });

  it('uses the name of a File when options.filename is missing', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document').reply(200, handleReply);

    await makeDeeplClient(server).translateDocumentUpload(
      new File(['abc'], 'report.txt'),
      null,
      'de',
    );

    expect(server.requests[0]?.body).toContain('name="file"; filename="report.txt"');
  });

  it('sends no source_lang part for an undefined source language, like null', async () => {
    const body = await uploadedBody({ filename: 'example.txt' }, undefined as unknown as null);

    expect(body).not.toContain('name="source_lang"');
    expect(body).toContain(part('target_lang', 'de'));
  });

  it.each([
    ['glossary', { glossary: 'g-1' }],
    ['glossaryIds', { glossaryIds: ['g-1'] }],
  ])('throws ArgumentError when %s is set without a source language', async (_, options) => {
    const server = fakeServer();

    const error = await makeDeeplClient(server)
      .translateDocumentUpload(file(), null, 'de', { filename: 'example.txt', ...options })
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.ArgumentError);
    expect(error.message).toBe('sourceLang is required if using a glossary');
    expect(server.requests).toHaveLength(0);
  });

  it.each([
    ['glossary', { glossary: null }],
    ['glossaryIds', { glossaryIds: null }],
    ['styleRule', { styleRule: null }],
    ['styleProfile', { styleProfile: null }],
    ['translationMemory', { translationMemory: null }],
  ])('treats a null %s as unset', async (_, options) => {
    const body = await uploadedBody({
      filename: 'example.txt',
      ...options,
    } as unknown as deepl.DocumentTranslateOptions);

    expect(body).toContain(part('target_lang', 'de'));
    for (const name of [
      'glossary_id',
      'glossary_ids',
      'style_id',
      'style_profile_id',
      'translation_memory_id',
    ]) {
      expect(body).not.toContain(`name="${name}"`);
    }
  });

  it('sends glossaryIds joined with commas', async () => {
    const body = await uploadedBody({ filename: 'example.txt', glossaryIds: ['g-1', 'g-2'] }, 'en');

    expect(body).toContain(part('glossary_ids', 'g-1,g-2'));
  });

  it('throws ArgumentError for a null glossaryIds element', async () => {
    await expect(
      makeDeeplClient(fakeServer()).translateDocumentUpload(file(), 'en', 'de', {
        filename: 'example.txt',
        glossaryIds: ['g-1', null],
      } as unknown as deepl.DocumentTranslateOptions),
    ).rejects.toThrow(deepl.ArgumentError);
  });

  it('sends typed extraBodyParameters as multipart strings, and removes null ones', async () => {
    const body = await uploadedBody(
      {
        filename: 'example.txt',
        extraBodyParameters: { enable_beta: true, n: 2, tags: ['a', 'b'], source_lang: null },
      },
      'en',
    );

    expect(body).toContain(part('enable_beta', 'true'));
    expect(body).toContain(part('n', '2'));
    expect(body).toContain(part('tags', 'a,b'));
    expect(body).not.toContain('name="source_lang"');
  });

  it('sends extraBodyParameters once, replacing parameters the SDK sets', async () => {
    const body = await uploadedBody({
      filename: 'example.txt',
      outputFormat: 'docx',
      extraBodyParameters: { output_format: 'pdf' },
    });

    expect(body).toContain(part('output_format', 'pdf'));
    expect(body).not.toContain(part('output_format', 'docx'));
  });

  it.each<[string | deepl.StyleProfile, string]>([
    ['sp-1', 'sp-1'],
    [{ styleProfileId: 'sp-2' } as deepl.StyleProfile, 'sp-2'],
  ])('sends the style profile ID of %p as one part', async (styleProfile, id) => {
    const body = await uploadedBody({ filename: 'example.txt', styleProfile });

    expect(body).toContain(part('style_profile_id', id));
    expect(body.split('name="style_profile_id"')).toHaveLength(2);
  });

  it('sends no optional parts when their options are unset', async () => {
    const body = await uploadedBody({ filename: 'example.txt' });

    for (const name of ['source_lang', 'style_profile_id', 'output_format', 'enable_watermark']) {
      expect(body).not.toContain(`name="${name}"`);
    }
  });

  it('sends enable_watermark=false when enableWatermark is false', async () => {
    const body = await uploadedBody({ filename: 'a.txt', enableWatermark: false });

    expect(body).toContain(part('enable_watermark', 'false'));
  });

  it('throws ArgumentError when options.filename is missing for content without a name', async () => {
    await expect(
      makeDeeplClient(fakeServer()).translateDocumentUpload(file(), null, 'de'),
    ).rejects.toThrow(deepl.ArgumentError);
  });

  it('throws ArgumentError for a string input, which deepl-node reads as a file path', async () => {
    const error = await makeDeeplClient(fakeServer())
      .translateDocumentUpload('example.txt' as unknown as deepl.BinaryInput, null, 'de', {
        filename: 'example.txt',
      })
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.ArgumentError);
    expect(error.message).toContain('deepl-fetch/fs');
  });

  it('retries when the server answers 429', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document').reply(429);
    server.on('POST', '/v2/document').reply(200, handleReply);

    await makeDeeplClient(server).translateDocumentUpload(file(), null, 'de', {
      filename: 'a.txt',
    });

    expect(server.requests).toHaveLength(2);
  });

  it('does not retry after a server error', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document').times(3).reply(500);

    const error = await makeDeeplClient(server)
      .translateDocumentUpload(file(), null, 'de', { filename: 'a.txt' })
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.DeepLError);
    expect(error.shouldRetry).toBe(false);
    expect(server.requests).toHaveLength(1);
  });

  // Every file type the API accepts, with the content type deepl-node sends for it.
  it.each([
    ['document.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['document.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
    ['document.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ['document.xlsm', 'application/vnd.ms-excel.sheet.macroenabled.12'],
    ['document.pdf', 'application/pdf'],
    ['document.htm', 'text/html'],
    ['document.html', 'text/html'],
    ['document.txt', 'text/plain'],
    ['document.xlf', 'application/xliff+xml'],
    ['document.xliff', 'application/octet-stream'],
    ['document.srt', 'application/x-subrip'],
    ['document.vtt', 'text/vtt'],
    ['document.idml', 'application/octet-stream'],
    ['document.xml', 'application/xml'],
    ['document.json', 'application/json'],
    ['document.yaml', 'text/yaml'],
    ['document.yml', 'text/yaml'],
    ['document.properties', 'application/octet-stream'],
    ['document.strings', 'application/octet-stream'],
    ['document.md', 'text/markdown'],
    ['document.markdown', 'text/markdown'],
    ['document.dita', 'application/octet-stream'],
    ['document.mif', 'application/vnd.mif'],
    ['document.zip', 'application/zip'],
    ['document.odt', 'application/vnd.oasis.opendocument.text'],
    ['document.rtf', 'application/rtf'],
    ['document.resx', 'application/octet-stream'],
    ['document.jpeg', 'image/jpeg'],
    ['document.jpg', 'image/jpeg'],
    ['document.png', 'image/png'],
    ['notes.TXT', 'text/plain'],
    ['data.unknown', 'application/octet-stream'],
  ])('sends the file part of %s with content type %s', async (filename, contentType) => {
    const server = fakeServer();
    server.on('POST', '/v2/document').reply(200, handleReply);

    await makeDeeplClient(server).translateDocumentUpload(
      new TextEncoder().encode('abc'),
      null,
      'de',
      {
        filename,
      },
    );

    // Some runtimes add a charset parameter to text types (Bun: ';charset=utf-8').
    const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    expect(server.requests[0]?.body).toMatch(
      new RegExp(
        escaped(`Content-Disposition: form-data; name="file"; filename="${filename}"\r\n`) +
          escaped(`Content-Type: ${contentType}`) +
          `(;\\s*charset=utf-8)?\\r\\n\\r\\nabc\\r\\n`,
      ),
    );
  });
});

describe('DeepLClient.translateDocumentGetStatus', () => {
  it('sends the document key and parses the status and document ID', async () => {
    const server = fakeServer();
    server
      .on('POST', '/v2/document/doc-id')
      .reply(200, { document_id: 'doc-id', status: 'translating', seconds_remaining: 3 });

    const status = await makeDeeplClient(server).translateDocumentGetStatus(handle);

    expect(server.requests[0]?.headers.get('content-type')).toStartWith(
      'application/x-www-form-urlencoded',
    );
    expect(server.requests[0]?.form().get('document_key')).toBe('doc-key');
    expect(status.documentId).toBe('doc-id');
    expect([status.status, status.ok(), status.secondsRemaining]).toEqual(['translating', true, 3]);
  });

  it("uses the handle's document ID when document_id is missing", async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/doc-id').reply(200, { status: 'done', billed_characters: 11 });

    const status = await makeDeeplClient(server).translateDocumentGetStatus(handle);

    expect(status.documentId).toBe('doc-id');
    expect([status.done(), status.billedCharacters]).toEqual([true, 11]);
  });

  it('keeps an unknown status as a string and treats it as ok', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/doc-id').reply(200, { status: 'resyncing' });

    const status = await makeDeeplClient(server).translateDocumentGetStatus(handle);

    const expected: deepl.DocumentStatus['status'] = 'resyncing';
    expect([status.status, status.ok(), status.done()]).toEqual([expected, true, false]);
  });

  it('URL-encodes the document ID in the path', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/a%2Fb%3F').reply(200, { status: 'done' });

    const status = await makeDeeplClient(server).translateDocumentGetStatus({
      documentId: 'a/b?',
      documentKey: handle.documentKey,
    });

    expect(status.done()).toBe(true);
  });

  it('throws a plain DeepLError when the server answers 503', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/doc-id').reply(503);

    const error = await makeDeeplClient(server, { maxRetries: 0 })
      .translateDocumentGetStatus(handle)
      .catch((e) => e);

    expect(error.constructor).toBe(deepl.DeepLError);
    expect([error.httpStatusCode, error.shouldRetry]).toEqual([503, true]);
  });

  it('parses an error status', async () => {
    const server = fakeServer();
    server
      .on('POST', '/v2/document/doc-id')
      .reply(200, { status: 'error', error_message: 'bad file' });

    const status = await makeDeeplClient(server).translateDocumentGetStatus(handle);

    expect([status.ok(), status.done(), status.errorMessage]).toEqual([false, false, 'bad file']);
  });

  it('throws NotFoundError when the document is not found', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/doc-id').reply(404, { message: 'nope' });

    await expect(makeDeeplClient(server).translateDocumentGetStatus(handle)).rejects.toThrow(
      'Not found, message: nope',
    );
  });
});

describe('DeepLClient.translateDocumentWaitUntilDone', () => {
  it('polls every 5 s until the document is done and resolves with the final status', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/doc-id').reply(200, { status: 'queued' });
    server.on('POST', '/v2/document/doc-id').reply(200, { status: 'resyncing' });
    server.on('POST', '/v2/document/doc-id').reply(200, { status: 'done', billed_characters: 11 });
    const clock = virtualClock();

    const status = await makeDeeplClient(server, { clock }).translateDocumentWaitUntilDone(handle);

    expect([status.ok(), status.done(), status.billedCharacters]).toEqual([true, true, 11]);
    expect(clock.sleeps).toEqual([5000, 5000]);
  });

  it('throws DeepLError with the error message when the translation fails', async () => {
    const server = fakeServer();
    server
      .on('POST', '/v2/document/doc-id')
      .reply(200, { status: 'error', error_message: 'bad file' });

    const error = await makeDeeplClient(server)
      .translateDocumentWaitUntilDone(handle)
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.DeepLError);
    expect(error.message).toBe('bad file');
  });

  it('throws DeepLError when timeoutMs expires, sleeping no longer than the time left', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/doc-id').times(2).reply(200, { status: 'translating' });
    const clock = virtualClock();

    const error = await makeDeeplClient(server, { clock })
      .translateDocumentWaitUntilDone(handle, { timeoutMs: 1 })
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.DeepLError);
    expect(error.message).toBe('Timeout of 1ms exceeded for document translation');
    expect(clock.sleeps).toEqual([1]);
  });
});

describe('DeepLClient.translateDocumentDownload', () => {
  it('sends the document key to the URL-encoded result path and writes the output', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/a%2Fb/result').reply(200, 'result');
    const output = collectingStream();

    await makeDeeplClient(server).translateDocumentDownload(
      { documentId: 'a/b', documentKey: handle.documentKey },
      output.stream,
    );

    expect(server.requests[0]?.form().get('document_key')).toBe('doc-key');
    expect(output.text()).toBe('result');
    expect(output.closed).toBe(true);
  });

  it('rejects with ConnectionError and aborts the output when the connection fails mid-download', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/doc-id/result').replyWith(cutOffBodyResponse);
    const output = collectingStream();

    const error = await makeDeeplClient(server)
      .translateDocumentDownload(handle, output.stream)
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.ConnectionError);
    expect(error.shouldRetry).toBe(true);
    expect(output.aborted).toBeDefined();
  });

  it('throws DocumentNotReadyError when the server answers 503', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/doc-id/result').reply(503);
    const output = collectingStream();

    await expect(
      makeDeeplClient(server, { maxRetries: 0 }).translateDocumentDownload(handle, output.stream),
    ).rejects.toThrow(deepl.DocumentNotReadyError);
    expect(output.text()).toBe('');
  });

  it('times out a download whose body stops arriving', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/doc-id/result').replyWith(() => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('partial'));
        },
      });
      return new Response(body, { status: 200 });
    });
    const output = collectingStream();

    const error = await makeDeeplClient(server, { minTimeout: 100 })
      .translateDocumentDownload(handle, output.stream)
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.ConnectionError);
    expect(output.aborted).toBeDefined();
  });
});

describe('DeepLClient.translateDocument', () => {
  it('uploads, polls and downloads the document', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document').reply(200, handleReply);
    server.on('POST', '/v2/document/doc-id').reply(200, { status: 'done', billed_characters: 5 });
    server.on('POST', '/v2/document/doc-id/result').reply(200, 'result');
    const output = collectingStream();

    const status = await makeDeeplClient(server).translateDocument(
      file(),
      output.stream,
      null,
      'de',
      {
        filename: 'a.txt',
      },
    );

    expect(output.text()).toBe('result');
    expect(status.billedCharacters).toBe(5);
  });

  it('throws DocumentTranslationError with the document handle when the translation fails', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document').reply(200, handleReply);
    server
      .on('POST', '/v2/document/doc-id')
      .reply(200, { status: 'error', error_message: 'Source and target language match' });
    const output = collectingStream();

    const error = await makeDeeplClient(server)
      .translateDocument(file(), output.stream, null, 'de', { filename: 'a.txt' })
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.DocumentTranslationError);
    expect(error.message).toContain('Source and target language match');
    expect(error.documentHandle).toEqual(handle);
  });

  it('rejects with DocumentTranslationError when timeoutMs expires', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document').reply(200, handleReply);
    server.on('POST', '/v2/document/doc-id').times(2).reply(200, { status: 'translating' });

    const error = await makeDeeplClient(server)
      .translateDocument(file(), collectingStream().stream, null, 'de', {
        filename: 'a.txt',
        timeoutMs: 1,
      })
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.DocumentTranslationError);
    expect(error.message).toContain('Timeout of 1ms exceeded');
    expect(error.documentHandle).toEqual(handle);
  });

  it('wraps an invalid argument in DocumentTranslationError without a handle', async () => {
    const server = fakeServer();

    const error = await makeDeeplClient(server)
      .translateDocument(file(), collectingStream().stream, null, 'de')
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.DocumentTranslationError);
    expect(error.documentHandle).toBeUndefined();
    expect(error.error).toBeInstanceOf(deepl.ArgumentError);
    expect(server.requests).toHaveLength(0);
  });

  it('copies httpStatusCode and shouldRetry from the cause into DocumentTranslationError', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document').reply(429);

    const error = await makeDeeplClient(server, { maxRetries: 0 })
      .translateDocument(file(), collectingStream().stream, null, 'de', { filename: 'a.txt' })
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.DocumentTranslationError);
    expect([error.httpStatusCode, error.shouldRetry]).toEqual([429, true]);
  });

  it('wraps a ConnectionError of the download in DocumentTranslationError', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document').reply(200, handleReply);
    server.on('POST', '/v2/document/doc-id').reply(200, { status: 'done' });
    server.on('POST', '/v2/document/doc-id/result').replyWith(cutOffBodyResponse);
    const output = collectingStream();

    const error = await makeDeeplClient(server)
      .translateDocument(file(), output.stream, null, 'de', { filename: 'a.txt' })
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.DocumentTranslationError);
    expect(error.error).toBeInstanceOf(deepl.ConnectionError);
    expect(output.aborted).toBeDefined();
  });
});
