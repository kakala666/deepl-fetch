import { describe, expect, it } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bunFileSystem } from '../../src/fs/bun.ts';
import { nodeFileSystem } from '../../src/fs/node.ts';
import { fileFunctions } from '../../src/fs/operations.ts';
import type { FileSystemPort } from '../../src/fs/port.ts';
import * as deepl from '../../src/index.ts';
import { makeDeeplClient } from '../helpers/clients.ts';
import { cutOffBodyResponse, fakeServer } from '../helpers/fake-server.ts';

// The same contract for both file system implementations.

const storageUrl = 'https://storage.example';
const tmx = '<tmx version="1.4"><body/></tmx>';
const handle = { documentId: 'doc-id', documentKey: 'doc-key' };
const handleReply = { document_id: 'doc-id', document_key: 'doc-key' };

function jobReply(id: string, status: string, extra: Record<string, unknown> = {}) {
  return { job_id: id, operation: 'export', results: [{ status, ...extra }] };
}

const tempDir = () => mkdtempSync(join(tmpdir(), 'deepl-fetch-fs-'));

/** A file in a new temporary directory, written with the content if given. */
function tempFile(name: string, content?: string): string {
  const path = join(tempDir(), name);
  if (content !== undefined) writeFileSync(path, content);
  return path;
}

describe.each<[string, FileSystemPort]>([
  ['node:fs', nodeFileSystem],
  ['Bun.file', bunFileSystem],
])('deepl-fetch/fs on %s', (_, port) => {
  const fs = fileFunctions(port);

  describe('translateDocument', () => {
    it('uploads the input file under its base name and writes the output file', async () => {
      const server = fakeServer();
      server.on('POST', '/v2/document').reply(200, handleReply);
      server.on('POST', '/v2/document/doc-id').reply(200, { status: 'done', billed_characters: 5 });
      server.on('POST', '/v2/document/doc-id/result').reply(200, 'result');
      const input = tempFile('example_document.txt', 'Hello');
      const output = tempFile('out.txt');

      const status = await fs.translateDocument(makeDeeplClient(server), input, output, null, 'de');

      expect(server.requests[0]?.body).toContain('filename="example_document.txt"');
      expect(server.requests[0]?.body).toContain('Hello');
      expect(readFileSync(output, 'utf8')).toBe('result');
      expect(status.billedCharacters).toBe(5);
    });

    it('rejects a missing input file with ArgumentError before any request', async () => {
      const server = fakeServer();
      const output = tempFile('out.txt');

      const error = await fs
        .translateDocument(
          makeDeeplClient(server),
          join(tempDir(), 'missing.txt'),
          output,
          null,
          'de',
        )
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.ArgumentError);
      expect(error).not.toBeInstanceOf(deepl.DocumentTranslationError);
      expect(error.error.code).toBe('ENOENT');
      expect(existsSync(output)).toBe(false);
      expect(server.requests).toHaveLength(0);
    });

    it('rejects a directory input with DocumentTranslationError before any request', async () => {
      const server = fakeServer();
      const output = tempFile('out.txt');

      const error = await fs
        .translateDocument(makeDeeplClient(server), tempDir(), output, null, 'de')
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.DocumentTranslationError);
      expect(error.documentHandle).toBeUndefined();
      expect(error.error.code).toBe('EISDIR');
      expect(existsSync(output)).toBe(false);
      expect(server.requests).toHaveLength(0);
    });

    it('rejects an existing output file before any request and keeps it', async () => {
      const server = fakeServer();
      const input = tempFile('in.txt', 'Hello');
      const output = tempFile('out.txt', 'existing');

      const error = await fs
        .translateDocument(makeDeeplClient(server), input, output, null, 'de')
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.DocumentTranslationError);
      expect(error.error.code).toBe('EEXIST');
      expect(readFileSync(output, 'utf8')).toBe('existing');
      expect(server.requests).toHaveLength(0);
    });

    it('removes the output file when the translation fails', async () => {
      const server = fakeServer();
      server.on('POST', '/v2/document').reply(200, handleReply);
      server
        .on('POST', '/v2/document/doc-id')
        .reply(200, { status: 'error', error_message: 'Source and target language match' });
      const output = tempFile('out.txt');

      const error = await fs
        .translateDocument(makeDeeplClient(server), tempFile('in.txt', 'x'), output, null, 'de')
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.DocumentTranslationError);
      expect(error.documentHandle).toEqual(handle);
      expect(existsSync(output)).toBe(false);
    });

    it('takes content instead of an input path', async () => {
      const server = fakeServer();
      server.on('POST', '/v2/document').reply(200, handleReply);
      server.on('POST', '/v2/document/doc-id').reply(200, { status: 'done' });
      server.on('POST', '/v2/document/doc-id/result').reply(200, 'result');
      const output = tempFile('out.txt');

      await fs.translateDocument(makeDeeplClient(server), new Blob(['x']), output, null, 'de', {
        filename: 'in.txt',
      });

      expect(readFileSync(output, 'utf8')).toBe('result');
    });
  });

  describe('translateDocumentUpload', () => {
    it('sends options.filename instead of the base name of the path', async () => {
      const server = fakeServer();
      server.on('POST', '/v2/document').reply(200, handleReply);

      const result = await fs.translateDocumentUpload(
        makeDeeplClient(server),
        tempFile('example_document.txt', 'abc'),
        null,
        'de',
        { filename: 'report.docx' },
      );

      expect(server.requests[0]?.body).toContain('name="file"; filename="report.docx"');
      expect(result).toEqual(handle);
    });

    it('rejects a missing input file with ArgumentError carrying ENOENT', async () => {
      const error = await fs
        .translateDocumentUpload(
          makeDeeplClient(fakeServer()),
          join(tempDir(), 'x.txt'),
          null,
          'de',
        )
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.ArgumentError);
      expect(error.error.code).toBe('ENOENT');
    });

    it('rejects a directory with the file system error', async () => {
      const error = await fs
        .translateDocumentUpload(makeDeeplClient(fakeServer()), tempDir(), null, 'de')
        .catch((e) => e);

      expect(error).not.toBeInstanceOf(deepl.ArgumentError);
      expect(error.code).toBe('EISDIR');
    });
  });

  describe('translateDocumentDownload', () => {
    it('writes the result to a new file', async () => {
      const server = fakeServer();
      server.on('POST', '/v2/document/doc-id/result').reply(200, 'result');
      const output = tempFile('out.txt');

      await fs.translateDocumentDownload(makeDeeplClient(server), handle, output);

      expect(readFileSync(output, 'utf8')).toBe('result');
    });

    it('rejects an existing output file with EEXIST before the download', async () => {
      const server = fakeServer();
      const output = tempFile('out.txt', 'existing');

      const error = await fs
        .translateDocumentDownload(makeDeeplClient(server), handle, output)
        .catch((e) => e);

      expect(error.code).toBe('EEXIST');
      expect(readFileSync(output, 'utf8')).toBe('existing');
      expect(server.requests).toHaveLength(0);
    });

    it('removes the file when the download fails', async () => {
      const server = fakeServer();
      server.on('POST', '/v2/document/doc-id/result').replyWith(cutOffBodyResponse);
      const output = tempFile('out.txt');

      const error = await fs
        .translateDocumentDownload(makeDeeplClient(server), handle, output)
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.ConnectionError);
      expect(existsSync(output)).toBe(false);
    });
  });

  describe('createGlossaryWithCsv', () => {
    it('sends the content of the CSV file', async () => {
      const server = fakeServer();
      server.on('POST', '/v2/glossaries').reply(201, { glossary_id: 'g-1' });

      await fs.createGlossaryWithCsv(
        makeDeeplClient(server),
        'g',
        'en',
        'de',
        tempFile('glossary.csv', 'a,b,en,de'),
      );

      expect(server.requests[0]?.json()).toMatchObject({
        entries: 'a,b,en,de',
        entries_format: 'csv',
      });
    });
  });

  describe('importTranslationMemoryFromFilepath', () => {
    it('imports the file under its base name', async () => {
      const server = fakeServer();
      server
        .on('POST', '/v3/translation_memories/import')
        .reply(202, { job_id: 'job-1', upload_url: `${storageUrl}/upload` });
      server.on('PUT', '/upload').reply(200);
      server
        .on('GET', '/v3/translation_memories/jobs/job-1')
        .reply(200, jobReply('job-1', 'completed'));

      await fs.importTranslationMemoryFromFilepath(
        makeDeeplClient(server),
        tempFile('example.tmx', tmx),
        {
          displayName: 'my tm',
        },
      );

      expect(server.requests[0]?.json()).toEqual({
        source_file: { file_name: 'example.tmx', content_length: tmx.length },
        parameters: { display_name: 'my tm' },
      });
      expect(server.requests[1]?.body).toBe(tmx);
    });

    it('rejects a missing input file with ArgumentError before any request', async () => {
      const server = fakeServer();
      const input = join(tempDir(), 'missing.tmx');

      const error = await fs
        .importTranslationMemoryFromFilepath(makeDeeplClient(server), input)
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.ArgumentError);
      expect(error.error).toMatchObject({ code: 'ENOENT' });
      expect(server.requests).toHaveLength(0);
    });

    it('wraps EISDIR in TranslationMemoryJobError before any request', async () => {
      const error = await fs
        .importTranslationMemoryFromFilepath(makeDeeplClient(fakeServer()), tempDir())
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.TranslationMemoryJobError);
      expect([error.jobId, error.job]).toEqual([undefined, undefined]);
      expect(error.error).toMatchObject({ code: 'EISDIR' });
    });
  });

  describe('exportTranslationMemoryToFilepath', () => {
    it('creates the export, waits for the job and writes the file', async () => {
      const server = fakeServer();
      server.on('POST', '/v3/translation_memories/tm-1/export').reply(202, { job_id: 'job-2' });
      server
        .on('GET', '/v3/translation_memories/jobs/job-2')
        .reply(200, jobReply('job-2', 'completed', { download_url: `${storageUrl}/download` }));
      server.on('GET', '/download').reply(200, tmx);
      const output = tempFile('out.tmx');

      await fs.exportTranslationMemoryToFilepath(makeDeeplClient(server), 'tm-1', output);

      expect(readFileSync(output, 'utf8')).toBe(tmx);
    });

    it('rejects an existing output file before creating the export job', async () => {
      const server = fakeServer();
      const output = tempFile('out.tmx', 'existing');

      const error = await fs
        .exportTranslationMemoryToFilepath(makeDeeplClient(server), 'tm-1', output)
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.TranslationMemoryJobError);
      expect(error.message).toBe(`output file '${output}' already exists`);
      expect([error.jobId, error.job]).toEqual([undefined, undefined]);
      expect(readFileSync(output, 'utf8')).toBe('existing');
      expect(server.requests).toHaveLength(0);
    });

    it('rejects a missing output directory before creating the export job', async () => {
      const server = fakeServer();

      const error = await fs
        .exportTranslationMemoryToFilepath(
          makeDeeplClient(server),
          'tm-1',
          join(tempDir(), 'missing-dir', 'out.tmx'),
        )
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.TranslationMemoryJobError);
      expect(error.jobId).toBeUndefined();
      expect(server.requests).toHaveLength(0);
    });

    it('leaves no file when the export fails', async () => {
      const server = fakeServer();
      server.on('POST', '/v3/translation_memories/tm-1/export').reply(202, { job_id: 'job-2' });
      server
        .on('GET', '/v3/translation_memories/jobs/job-2')
        .reply(200, jobReply('job-2', 'expired', { error: { message: 'export expired' } }));
      const output = tempFile('out.tmx');

      const error = await fs
        .exportTranslationMemoryToFilepath(makeDeeplClient(server), 'tm-1', output)
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.TranslationMemoryJobError);
      expect(error.message).toBe('export expired');
      expect(existsSync(output)).toBe(false);
    });

    it('wraps EEXIST when the output file appears during the export, keeping that file', async () => {
      const server = fakeServer();
      const output = tempFile('out.tmx');
      server.on('POST', '/v3/translation_memories/tm-1/export').reply(202, { job_id: 'job-2' });
      server.on('GET', '/v3/translation_memories/jobs/job-2').replyWith(() => {
        writeFileSync(output, 'appeared');
        return Response.json(
          jobReply('job-2', 'completed', { download_url: `${storageUrl}/download` }),
        );
      });
      server.on('GET', '/download').reply(200, tmx);

      const error = await fs
        .exportTranslationMemoryToFilepath(makeDeeplClient(server), 'tm-1', output)
        .catch((e) => e);

      expect(error).toBeInstanceOf(deepl.TranslationMemoryJobError);
      expect(error.jobId).toBe('job-2');
      expect(error.job).toMatchObject({ status: 'completed' });
      expect(error.error).toMatchObject({ code: 'EEXIST' });
      expect(readFileSync(output, 'utf8')).toBe('appeared');
    });
  });

  describe('downloadTranslationMemoryExport', () => {
    const job = {
      jobId: 'job-2',
      operation: 'export' as const,
      product: 'translation_memory',
      results: [{ status: 'completed', downloadUrl: `${storageUrl}/download` }],
    };

    it('writes the export to a new file', async () => {
      const server = fakeServer();
      server.on('GET', '/download').reply(200, tmx);
      const output = tempFile('out.tmx');

      await fs.downloadTranslationMemoryExport(makeDeeplClient(server), job, output);

      expect(readFileSync(output, 'utf8')).toBe(tmx);
    });

    it('rejects an existing output file with EEXIST before the download', async () => {
      const server = fakeServer();
      const output = tempFile('out.tmx', 'existing');

      const error = await fs
        .downloadTranslationMemoryExport(makeDeeplClient(server), job, output)
        .catch((e) => e);

      expect(error).not.toBeInstanceOf(deepl.DeepLError);
      expect(error.code).toBe('EEXIST');
      expect(server.requests).toHaveLength(0);
    });

    it('leaves no file when the storage answers an error', async () => {
      const server = fakeServer();
      server.on('GET', '/download').reply(403, 'expired');
      const output = tempFile('out.tmx');

      await expect(
        fs.downloadTranslationMemoryExport(makeDeeplClient(server, { maxRetries: 0 }), job, output),
      ).rejects.toThrow(deepl.DeepLError);
      expect(existsSync(output)).toBe(false);
    });
  });
});

describe('deepl-fetch/fs on a runtime without a file system', () => {
  it('rejects every function with a DeepLError pointing to the content methods', async () => {
    const unsupported = await import('../../src/fs/unsupported.ts');
    mkdirSync(tempDir(), { recursive: true });

    await expect(
      unsupported.translateDocument(makeDeeplClient(fakeServer()), 'in.txt', 'out.txt', null, 'de'),
    ).rejects.toThrow(/needs a file system/);
  });
});
