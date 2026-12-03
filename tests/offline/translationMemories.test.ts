import { describe, expect, it } from 'bun:test';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { cutOffBodyResponse, fakeServer } from '../helpers/fake-server.ts';
import { collectingStream } from '../helpers/streams.ts';
import { virtualClock } from '../helpers/virtual-clock.ts';

const storageUrl = 'https://storage.example';
const tmx = '<tmx version="1.4"><body/></tmx>';
const tmxBytes = () => new TextEncoder().encode(tmx);
const jobPath = '/v3/translation_memories/jobs/job-1';

const tmReply = {
  translation_memory_id: 'tm-1',
  name: 'my tm',
  source_language: 'de',
  target_languages: ['en'],
  segment_count: 3,
  creation_time: '2025-01-02T03:04:05Z',
  updated_time: '2025-01-03T03:04:05Z',
};

function jobReply(status: string, extra: Record<string, unknown> = {}) {
  return {
    job_id: 'job-1',
    operation: 'import',
    product: 'translation_memory',
    creation_time: '2025-01-02T03:04:05Z',
    updated_time: '2025-01-03T03:04:05Z',
    results: [{ status, ...extra }],
  };
}

describe('DeepLClient.listTranslationMemories', () => {
  it('sends no query by default and parses the translation memories', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/translation_memories').reply(200, { translation_memories: [tmReply] });

    const result = await makeDeeplClient(server).listTranslationMemories();

    expect(server.requests[0]?.url.search).toBe('');
    expect(result).toEqual([
      {
        translationMemoryId: 'tm-1',
        name: 'my tm',
        sourceLanguage: 'de',
        targetLanguages: ['en'],
        segmentCount: 3,
        creationTime: new Date('2025-01-02T03:04:05Z'),
        updatedTime: new Date('2025-01-03T03:04:05Z'),
      },
    ]);
  });

  it('sends page and page_size', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/translation_memories').reply(200, { translation_memories: [] });

    await makeDeeplClient(server).listTranslationMemories(1, 5);

    expect(server.requests[0]?.url.search).toBe('?page=1&page_size=5');
  });
});

describe('DeepLClient.getTranslationMemory', () => {
  it.each([
    ['an ID', 'tm-1'],
    ['a TranslationMemoryInfo', { translationMemoryId: 'tm-1' } as deepl.TranslationMemoryInfo],
  ])('sends GET for %s', async (_, translationMemory) => {
    const server = fakeServer();
    server.on('GET', '/v3/translation_memories/tm-1').reply(200, tmReply);

    const result = await makeDeeplClient(server).getTranslationMemory(translationMemory);

    expect(result.translationMemoryId).toBe('tm-1');
  });

  it('URL-encodes the translation memory ID and leaves invalid timestamps undefined', async () => {
    const server = fakeServer();
    server
      .on('GET', '/v3/translation_memories/a%2Fb%3F')
      .reply(200, { ...tmReply, creation_time: 'x', updated_time: null });

    const result = await makeDeeplClient(server).getTranslationMemory('a/b?');

    expect([result.creationTime, result.updatedTime]).toEqual([undefined, undefined]);
  });

  it('throws NotFoundError when the translation memory does not exist', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/translation_memories/tm-1').reply(404, { message: 'm' });

    await expect(makeDeeplClient(server).getTranslationMemory('tm-1')).rejects.toThrow(
      deepl.NotFoundError,
    );
  });
});

describe('DeepLClient.listTranslationMemorySegments', () => {
  it('sends no query by default and parses the segments', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/translation_memories/tm-1/segments').reply(200, {
      segments: [
        {
          source_segment_id: 'seg-1',
          source_text: 'Hallo',
          creation_time: '2025-01-02T03:04:05Z',
          targets: [{ target_segment_id: 'tgt-1', target_language: 'en', target_text: 'Hello' }],
        },
      ],
      segment_count: 1,
      next_page_cursor: 'cursor-2',
    });

    const result = await makeDeeplClient(server).listTranslationMemorySegments('tm-1');

    expect(server.requests[0]?.url.search).toBe('');
    expect(result.segmentCount).toBe(1);
    expect(result.nextPageCursor).toBe('cursor-2');
    expect(result.segments[0]).toMatchObject({
      sourceSegmentId: 'seg-1',
      sourceText: 'Hallo',
      creationTime: new Date('2025-01-02T03:04:05Z'),
      targets: [{ targetSegmentId: 'tgt-1', targetLanguage: 'en', targetText: 'Hello' }],
    });
  });

  it('sends the paging and filter options, with spaces encoded as %20', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/translation_memories/a%2Fb/segments').reply(200, { segments: [] });

    const result = await makeDeeplClient(server).listTranslationMemorySegments('a/b', {
      pageSize: 5,
      pageCursor: 'c1',
      filterText: 'Nummer 7',
      filterCaseSensitive: true,
    });

    expect(server.requests[0]?.url.search).toBe(
      '?page_size=5&page_cursor=c1&filter_text=Nummer%207&filter_case_sensitive=true',
    );
    expect(result).toEqual({ segments: [], segmentCount: 0, nextPageCursor: undefined });
  });
});

describe('DeepLClient.deleteTranslationMemory', () => {
  it('sends DELETE for the URL-encoded translation memory ID', async () => {
    const server = fakeServer();
    server.on('DELETE', '/v3/translation_memories/a%2Fb').reply(204);

    await makeDeeplClient(server).deleteTranslationMemory('a/b');

    expect(server.pending()).toEqual([]);
  });
});

describe('DeepLClient.createTranslationMemoryImport', () => {
  it('sends the source file and display name as JSON and parses the import', async () => {
    const server = fakeServer();
    server.on('POST', '/v3/translation_memories/import').reply(202, {
      job_id: 'job-1',
      upload_url: `${storageUrl}/upload`,
      expires_at: '2025-01-02T03:04:05Z',
    });

    const result = await makeDeeplClient(server).createTranslationMemoryImport('a.tmx', 10, {
      contentType: 'application/xml',
      displayName: 'my tm',
    });

    expect(server.requests[0]?.headers.get('content-type')).toBe('application/json');
    expect(server.requests[0]?.json()).toEqual({
      source_file: { file_name: 'a.tmx', content_length: 10, content_type: 'application/xml' },
      parameters: { display_name: 'my tm' },
    });
    expect(result).toEqual({
      jobId: 'job-1',
      uploadUrl: `${storageUrl}/upload`,
      expiresAt: new Date('2025-01-02T03:04:05Z'),
    });
  });

  it('sends only the file name and length when there are no options', async () => {
    const server = fakeServer();
    server
      .on('POST', '/v3/translation_memories/import')
      .reply(202, { job_id: 'job-1', upload_url: `${storageUrl}/upload` });

    await makeDeeplClient(server).createTranslationMemoryImport('a.tmx', 10);

    expect(server.requests[0]?.json()).toEqual({
      source_file: { file_name: 'a.tmx', content_length: 10 },
    });
  });

  it('merges extraBodyParameters last into the JSON body', async () => {
    const server = fakeServer();
    server
      .on('POST', '/v3/translation_memories/import')
      .reply(202, { job_id: 'job-1', upload_url: `${storageUrl}/upload` });

    await makeDeeplClient(server).createTranslationMemoryImport('a.tmx', 10, {
      displayName: 'my tm',
      extraBodyParameters: { parameters: 'overridden', beta: 'x' },
    });

    expect(server.requests[0]?.json()).toEqual({
      source_file: { file_name: 'a.tmx', content_length: 10 },
      parameters: 'overridden',
      beta: 'x',
    });
  });
});

describe('DeepLClient.uploadTranslationMemoryFile', () => {
  it('puts the file to the upload URL with the content type, and without credentials', async () => {
    const server = fakeServer();
    server.on('PUT', '/upload').reply(200);

    await makeDeeplClient(server, { headers: { 'X-Corp-Token': 't' } }).uploadTranslationMemoryFile(
      { jobId: 'job-1', uploadUrl: `${storageUrl}/upload?sig=1` },
      tmxBytes(),
      'text/xml',
    );

    const request = server.requests[0];
    expect(request?.url.href).toBe(`${storageUrl}/upload?sig=1`);
    expect(request?.headers.get('content-type')).toBe('text/xml');
    expect(request?.headers.get('user-agent')).toStartWith('deepl-fetch/');
    expect(request?.headers.get('authorization')).toBeNull();
    expect(request?.headers.get('x-corp-token')).toBeNull();
    expect(request?.body).toBe(tmx);
  });

  it('sends application/xml by default', async () => {
    const server = fakeServer();
    server.on('PUT', '/upload').reply(200);

    await makeDeeplClient(server).uploadTranslationMemoryFile(`${storageUrl}/upload`, tmxBytes());

    expect(server.requests[0]?.headers.get('content-type')).toBe('application/xml');
  });

  it('throws a plain DeepLError with the status when the storage rejects the upload', async () => {
    const server = fakeServer();
    server.on('PUT', '/upload').reply(403, 'expired');

    const error = await makeDeeplClient(server)
      .uploadTranslationMemoryFile(`${storageUrl}/upload`, tmxBytes())
      .catch((e) => e);

    expect(error.constructor).toBe(deepl.DeepLError);
    expect(error.message).toContain('HTTP status: 403, content: expired');
    expect([error.httpStatusCode, error.shouldRetry]).toEqual([403, false]);
  });

  it('reports shouldRetry for storage server errors', async () => {
    const server = fakeServer();
    server.on('PUT', '/upload').reply(500, 'down');

    const error = await makeDeeplClient(server, { maxRetries: 0 })
      .uploadTranslationMemoryFile(`${storageUrl}/upload`, tmxBytes())
      .catch((e) => e);

    expect([error.httpStatusCode, error.shouldRetry]).toEqual([500, true]);
  });

  it('does not log the signature of the upload URL', async () => {
    const server = fakeServer();
    server.on('PUT', '/upload').reply(200);
    const messages: string[] = [];
    const logger = {
      debug: (m: string) => messages.push(m),
      info: (m: string) => messages.push(m),
    };

    await makeDeeplClient(server, { logger }).uploadTranslationMemoryFile(
      `${storageUrl}/upload?sig=secret`,
      tmxBytes(),
    );

    expect(messages.join('\n')).not.toContain('secret');
  });

  it('throws ArgumentError when the upload URL is empty', async () => {
    await expect(
      makeDeeplClient(fakeServer()).uploadTranslationMemoryFile('', tmxBytes()),
    ).rejects.toThrow(deepl.ArgumentError);
  });
});

describe('DeepLClient.getTranslationMemoryJob', () => {
  it('requests the job and parses its result', async () => {
    const server = fakeServer();
    server.on('GET', jobPath).reply(
      200,
      jobReply('completed', {
        translation_memory_id: 'tm-1',
        skipped_segment_count: 2,
        download_url: `${storageUrl}/download`,
      }),
    );

    const job = await makeDeeplClient(server).getTranslationMemoryJob('job-1');

    expect(job).toMatchObject({
      jobId: 'job-1',
      operation: 'import',
      creationTime: new Date('2025-01-02T03:04:05Z'),
      updatedTime: new Date('2025-01-03T03:04:05Z'),
    });
    expect(job.results).toEqual([
      {
        status: 'completed',
        requiredAction: undefined,
        downloadUrl: `${storageUrl}/download`,
        expiresAt: undefined,
        errorMessage: undefined,
        translationMemoryId: 'tm-1',
        skippedSegmentCount: 2,
      },
    ]);
  });

  it('accepts a TranslationMemoryJob and URL-encodes its ID in the path', async () => {
    const server = fakeServer();
    server.on('GET', '/v3/translation_memories/jobs/a%2Fb').reply(200, jobReply('processing'));

    await makeDeeplClient(server).getTranslationMemoryJob({
      jobId: 'a/b',
    } as deepl.TranslationMemoryJob);

    expect(server.pending()).toEqual([]);
  });

  it.each([
    ['completed', true, true],
    ['downloaded', false, true],
    ['processing', false, true],
    ['failed', false, false],
    ['expired', false, false],
    ['something_new', false, true],
  ])('parses status %s with done %s and ok %s', async (status, done, ok) => {
    const server = fakeServer();
    server.on('GET', jobPath).reply(200, jobReply(status));

    const job = await makeDeeplClient(server).getTranslationMemoryJob('job-1');

    expect(job.status).toBe(status);
    expect(job.result).toBe(job.results[0] as deepl.TranslationMemoryJobResult);
    expect([job.done(), job.ok()]).toEqual([done, ok]);
  });

  it('parses a job without results as not done and ok', async () => {
    const server = fakeServer();
    server.on('GET', jobPath).reply(200, { job_id: 'job-1', operation: 'import', results: [] });

    const job = await makeDeeplClient(server).getTranslationMemoryJob('job-1');

    expect([job.result, job.status, job.done(), job.ok()]).toEqual([
      undefined,
      undefined,
      false,
      true,
    ]);
  });

  it('reads creationTime and updatedTime as invalid Dates when missing or malformed', async () => {
    const { updated_time: _u, ...withoutUpdatedTime } = jobReply('processing');
    const server = fakeServer();
    server
      .on('GET', jobPath)
      .reply(200, { ...withoutUpdatedTime, creation_time: 'not a timestamp' });

    const job = await makeDeeplClient(server).getTranslationMemoryJob('job-1');

    expect(job.creationTime.getTime()).toBeNaN();
    expect(job.updatedTime.getTime()).toBeNaN();
  });
});

describe('DeepLClient.waitUntilTranslationMemoryJobDone', () => {
  it('polls every 5 s through awaiting_input, unknown statuses and no result until completed', async () => {
    const server = fakeServer();
    server.on('GET', jobPath).reply(200, jobReply('awaiting_input'));
    server.on('GET', jobPath).reply(200, jobReply('something_new'));
    server.on('GET', jobPath).reply(200, { job_id: 'job-1', operation: 'import', results: [] });
    server.on('GET', jobPath).reply(200, jobReply('completed'));
    const clock = virtualClock();

    const job = await makeDeeplClient(server, { clock }).waitUntilTranslationMemoryJobDone('job-1');

    expect(job.status).toBe('completed');
    expect(clock.sleeps).toEqual([5000, 5000, 5000]);
  });

  it.each([
    ['failed', { error: { message: 'bad tmx' } }, 'bad tmx'],
    ['expired', {}, 'Job expired'],
  ])('throws DeepLError when the job is %s', async (status, extra, message) => {
    const server = fakeServer();
    server.on('GET', jobPath).reply(200, jobReply(status, extra));

    await expect(
      makeDeeplClient(server).waitUntilTranslationMemoryJobDone('job-1'),
    ).rejects.toThrow(message);
  });

  it.each([
    ['WaitOptions', { timeoutMs: 1 }],
    ['a number', 1],
  ])('throws DeepLError when the timeout given as %s is exceeded', async (_, options) => {
    const server = fakeServer();
    server.on('GET', jobPath).times(2).reply(200, jobReply('processing'));

    await expect(
      makeDeeplClient(server).waitUntilTranslationMemoryJobDone('job-1', options),
    ).rejects.toThrow('Timeout of 1ms exceeded');
  });
});

describe('DeepLClient.createTranslationMemoryExport', () => {
  it.each([
    [202, false],
    [200, true],
  ])('answered with %i parses reusedExisting as %s', async (status, reusedExisting) => {
    const server = fakeServer();
    server
      .on('POST', '/v3/translation_memories/tm-1/export')
      .reply(status, { job_id: 'job-2', parameters: { translation_memory_id: 'tm-1' } });

    const result = await makeDeeplClient(server).createTranslationMemoryExport('tm-1');

    expect(result).toEqual({ jobId: 'job-2', translationMemoryId: 'tm-1', reusedExisting });
  });

  it('sends the export request to the URL-encoded path without body or Content-Type', async () => {
    const server = fakeServer();
    server.on('POST', '/v3/translation_memories/a%2Fb/export').reply(202, { job_id: 'j' });

    await makeDeeplClient(server).createTranslationMemoryExport('a/b');

    expect(server.requests[0]?.body).toBe('');
    expect(server.requests[0]?.headers.get('content-type')).toBeNull();
  });
});

describe('DeepLClient.downloadTranslationMemoryExport', () => {
  // A hand-built job without done(), ok() or the timestamps, as callers may pass one
  const job = (downloadUrl?: string) => ({
    jobId: 'job-2',
    operation: 'export' as const,
    product: 'translation_memory',
    results: [{ status: 'completed', downloadUrl }],
  });

  it('streams the download URL to the output, without credentials', async () => {
    const server = fakeServer();
    server.on('GET', '/download').reply(200, tmx);
    const output = collectingStream();

    await makeDeeplClient(server).downloadTranslationMemoryExport(
      job(`${storageUrl}/download?sig=1`),
      output.stream,
    );

    expect(server.requests[0]?.url.href).toBe(`${storageUrl}/download?sig=1`);
    expect(server.requests[0]?.headers.get('authorization')).toBeNull();
    expect(output.text()).toBe(tmx);
  });

  it.each([
    [403, false],
    [404, false],
    [456, false],
    [503, true],
  ])('throws a plain DeepLError for a %i from the storage', async (status, shouldRetry) => {
    const server = fakeServer();
    server.on('GET', '/download').reply(status, 'storage error');

    const error = await makeDeeplClient(server, { maxRetries: 0 })
      .downloadTranslationMemoryExport(job(`${storageUrl}/download`), collectingStream().stream)
      .catch((e) => e);

    expect(error.constructor).toBe(deepl.DeepLError);
    expect(error.message).toContain('storage error');
    expect(error).toMatchObject({ httpStatusCode: status, shouldRetry });
  });

  it('aborts the output when the download is cut off', async () => {
    const server = fakeServer();
    server.on('GET', '/download').replyWith(cutOffBodyResponse);
    const output = collectingStream();

    const error = await makeDeeplClient(server)
      .downloadTranslationMemoryExport(job(`${storageUrl}/download`), output.stream)
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.ConnectionError);
    expect(output.aborted).toBeDefined();
  });

  it('throws DeepLError when the job has no download URL', async () => {
    const error = await makeDeeplClient(fakeServer())
      .downloadTranslationMemoryExport(job(), collectingStream().stream)
      .catch((e) => e);

    expect(error.constructor).toBe(deepl.DeepLError);
  });
});

describe('DeepLClient.importTranslationMemory', () => {
  it('creates the import, uploads the content and waits for the job', async () => {
    const server = fakeServer();
    server
      .on('POST', '/v3/translation_memories/import')
      .reply(202, { job_id: 'job-1', upload_url: `${storageUrl}/upload` });
    server.on('PUT', '/upload').reply(200);
    server.on('GET', jobPath).reply(200, jobReply('completed'));

    const job = await makeDeeplClient(server).importTranslationMemory(tmxBytes(), {
      fileName: 'mem.tmx',
      displayName: 'my tm',
      extraBodyParameters: { beta: 'x' },
    });

    expect(server.requests[0]?.json()).toEqual({
      source_file: { file_name: 'mem.tmx', content_length: tmx.length },
      parameters: { display_name: 'my tm' },
      beta: 'x',
    });
    expect(server.requests[1]?.body).toBe(tmx);
    expect(job.status).toBe('completed');
  });

  it.each<[string, () => deepl.BinaryInput, Partial<deepl.ImportTranslationMemoryOptions>, string]>(
    [
      ['displayName for bytes', tmxBytes, { displayName: 'my tm' }, 'my tm'],
      ['the name of a File', () => new File([tmx], 'from-file.tmx'), {}, 'from-file.tmx'],
    ],
  )('uses %s as the file name', async (_, input, options, fileName) => {
    const server = fakeServer();
    server
      .on('POST', '/v3/translation_memories/import')
      .reply(202, { job_id: 'job-1', upload_url: `${storageUrl}/upload` });
    server.on('PUT', '/upload').reply(200);
    server.on('GET', jobPath).reply(200, jobReply('completed'));

    await makeDeeplClient(server).importTranslationMemory(input(), options);

    expect(
      (server.requests[0]?.json() as { source_file: { file_name: string } }).source_file.file_name,
    ).toBe(fileName);
  });

  it('wraps the ArgumentError for content without fileName or displayName', async () => {
    const server = fakeServer();

    const error = await makeDeeplClient(server)
      .importTranslationMemory(tmxBytes())
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.TranslationMemoryJobError);
    expect([error.jobId, error.job]).toEqual([undefined, undefined]);
    expect(error.error).toBeInstanceOf(deepl.ArgumentError);
    expect(server.requests).toHaveLength(0);
  });

  it('rejects with TranslationMemoryJobError carrying the job when the import fails', async () => {
    const server = fakeServer();
    server
      .on('POST', '/v3/translation_memories/import')
      .reply(202, { job_id: 'job-1', upload_url: `${storageUrl}/upload` });
    server.on('PUT', '/upload').reply(200);
    server.on('GET', jobPath).reply(200, jobReply('failed', { error: { message: 'invalid TMX' } }));

    const error = await makeDeeplClient(server)
      .importTranslationMemory(tmxBytes(), { fileName: 'a.tmx' })
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.TranslationMemoryJobError);
    expect(error.message).toBe('invalid TMX');
    expect(error.jobId).toBe('job-1');
    expect(error.job).toMatchObject({ jobId: 'job-1', status: 'failed' });
    expect(error.error).toBeInstanceOf(deepl.DeepLError);
  });

  it('carries the job ID but no job status when the upload fails', async () => {
    const server = fakeServer();
    server
      .on('POST', '/v3/translation_memories/import')
      .reply(202, { job_id: 'job-1', upload_url: `${storageUrl}/upload` });
    server.on('PUT', '/upload').reply(403, 'expired');

    const error = await makeDeeplClient(server, { maxRetries: 0 })
      .importTranslationMemory(tmxBytes(), { fileName: 'a.tmx' })
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.TranslationMemoryJobError);
    expect(error.jobId).toBe('job-1');
    expect(error.job).toBeUndefined();
    expect([error.httpStatusCode, error.shouldRetry]).toEqual([403, false]);
  });
});

describe('DeepLClient.exportTranslationMemory', () => {
  it('creates the export, waits for the job and downloads into the output', async () => {
    const server = fakeServer();
    server.on('POST', '/v3/translation_memories/tm-1/export').reply(202, { job_id: 'job-2' });
    server
      .on('GET', '/v3/translation_memories/jobs/job-2')
      .reply(200, jobReply('completed', { download_url: `${storageUrl}/download` }));
    server.on('GET', '/download').reply(200, tmx);
    const output = collectingStream();

    const job = await makeDeeplClient(server).exportTranslationMemory('tm-1', output.stream);

    expect(output.text()).toBe(tmx);
    expect(job.status).toBe('completed');
  });

  it('wraps an ArgumentError for a null translation memory', async () => {
    const error = await makeDeeplClient(fakeServer())
      .exportTranslationMemory(null as never, collectingStream().stream)
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.TranslationMemoryJobError);
    expect(error.error).toBeInstanceOf(deepl.ArgumentError);
    expect(error.jobId).toBeUndefined();
  });

  it('rejects with TranslationMemoryJobError carrying the job when the export fails', async () => {
    const server = fakeServer();
    server.on('POST', '/v3/translation_memories/tm-1/export').reply(202, { job_id: 'job-2' });
    server
      .on('GET', '/v3/translation_memories/jobs/job-2')
      .reply(200, jobReply('expired', { error: { message: 'export expired' } }));

    const error = await makeDeeplClient(server)
      .exportTranslationMemory('tm-1', collectingStream().stream)
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.TranslationMemoryJobError);
    expect(error.message).toBe('export expired');
    expect(error.jobId).toBe('job-2');
    expect(error.job).toMatchObject({ status: 'expired' });
  });

  it('copies the status code of a failed storage download', async () => {
    const server = fakeServer();
    server.on('POST', '/v3/translation_memories/tm-1/export').reply(202, { job_id: 'job-2' });
    server
      .on('GET', '/v3/translation_memories/jobs/job-2')
      .reply(200, jobReply('completed', { download_url: `${storageUrl}/download` }));
    server.on('GET', '/download').reply(503, 'unavailable');

    const error = await makeDeeplClient(server, { maxRetries: 0 })
      .exportTranslationMemory('tm-1', collectingStream().stream)
      .catch((e) => e);

    expect(error).toBeInstanceOf(deepl.TranslationMemoryJobError);
    expect(error.error.constructor).toBe(deepl.DeepLError);
    expect([error.httpStatusCode, error.shouldRetry]).toEqual([503, true]);
  });
});

describe('translation memory argument checks', () => {
  it.each<[string, (c: deepl.DeepLClient) => Promise<unknown>]>([
    ['getTranslationMemory with an empty ID', (c) => c.getTranslationMemory('')],
    [
      'getTranslationMemory without ID',
      (c) => c.getTranslationMemory({} as deepl.TranslationMemoryInfo),
    ],
    ['getTranslationMemory with null', (c) => c.getTranslationMemory(null as never)],
    [
      'listTranslationMemorySegments with null',
      (c) => c.listTranslationMemorySegments(null as never),
    ],
    ['deleteTranslationMemory with null', (c) => c.deleteTranslationMemory(null as never)],
    [
      'createTranslationMemoryExport with null',
      (c) => c.createTranslationMemoryExport(null as never),
    ],
    [
      'createTranslationMemoryImport with an empty file name',
      (c) => c.createTranslationMemoryImport('', 10),
    ],
    [
      'createTranslationMemoryImport with no content',
      (c) => c.createTranslationMemoryImport('a.tmx', 0),
    ],
    ['getTranslationMemoryJob with an empty ID', (c) => c.getTranslationMemoryJob('')],
  ])('%s throws ArgumentError without a request', async (_, call) => {
    const server = fakeServer();

    await expect(call(makeDeeplClient(server))).rejects.toThrow(deepl.ArgumentError);
    expect(server.requests).toHaveLength(0);
  });
});
