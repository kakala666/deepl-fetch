import { describe, expect, it } from 'bun:test';
import { realClock } from '../../src/core/clock.ts';
import * as deepl from '../../src/index.ts';
import { makeAdminClient, makeDeeplClient } from '../helpers/clients.ts';
import { fakeServer } from '../helpers/fake-server.ts';
import { collectingStream } from '../helpers/streams.ts';

/** Returns a signal that aborts with the returned reason after the given delay. */
function abortAfter(ms: number): { signal: AbortSignal; reason: Error } {
  const controller = new AbortController();
  const reason = new Error('cancelled by caller');
  setTimeout(() => controller.abort(reason), ms);
  return { signal: controller.signal, reason };
}

describe('signal option', () => {
  it('rejects with the abort reason, unwrapped, when the request in flight is aborted', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').hangs();
    const { signal, reason } = abortAfter(50);

    const error = await makeDeeplClient(server)
      .getUsage({ signal })
      .catch((e) => e);

    expect(error).toBe(reason);
  });

  it('cancels the DeepLAdminClient request in flight', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/admin/developer-keys').hangs();
    const { signal, reason } = abortAfter(50);

    const error = await makeAdminClient(server)
      .listDeveloperKeys({ signal })
      .catch((e) => e);

    expect(error).toBe(reason);
  });

  it('rejects without sending a request when the signal is already aborted', async () => {
    const server = fakeServer();
    const controller = new AbortController();
    controller.abort();

    const error = await makeDeeplClient(server)
      .getUsage({ signal: controller.signal })
      .catch((e) => e);

    expect(error.name).toBe('AbortError');
    expect(error).not.toBeInstanceOf(deepl.DeepLError);
    expect(server.requests).toHaveLength(0);
  });

  it('stops retrying when aborted during the backoff sleep', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').reply(503);
    const { signal, reason } = abortAfter(100);
    const started = Date.now();

    // A real clock: the backoff sleep must actually be in progress when the signal aborts.
    const error = await makeDeeplClient(server, { clock: realClock })
      .getUsage({ signal })
      .catch((e) => e);

    expect(error).toBe(reason);
    expect(Date.now() - started).toBeLessThan(900);
  });

  it('rejects with the abort reason while the response body is being read', async () => {
    const server = fakeServer();
    server.on('GET', '/v2/usage').replyWith(() => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"character_'));
        },
      });
      return new Response(body, { status: 200 });
    });
    const { signal, reason } = abortAfter(100);

    const error = await makeDeeplClient(server)
      .getUsage({ signal })
      .catch((e) => e);

    expect(error).toBe(reason);
  });
});

describe('signal option of document translation', () => {
  const handle = { documentId: 'doc-id', documentKey: 'doc-key' };
  const handleReply = { document_id: handle.documentId, document_key: handle.documentKey };

  /** A response whose body sends one chunk and then stalls, like a slow connection. */
  const stalledBody = (status: number) => () =>
    new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"message":'));
        },
      }),
      { status },
    );

  it('cancels translateDocumentWaitUntilDone between status checks', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/doc-id').reply(200, { status: 'queued' });
    const { signal, reason } = abortAfter(100);
    const started = Date.now();

    // A real clock: the poll interval must actually be in progress when the signal aborts.
    const error = await makeDeeplClient(server, { clock: realClock })
      .translateDocumentWaitUntilDone(handle, { signal })
      .catch((e) => e);

    expect(error).toBe(reason);
    expect(Date.now() - started).toBeLessThan(4000);
  });

  it('rejects translateDocument with the abort reason, not a DocumentTranslationError', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document').reply(200, handleReply);
    server.on('POST', '/v2/document/doc-id').reply(200, { status: 'queued' });
    const output = collectingStream();
    const { signal, reason } = abortAfter(100);

    const error = await makeDeeplClient(server, { clock: realClock })
      .translateDocument(new TextEncoder().encode('Hello'), output.stream, null, 'de', {
        filename: 'in.txt',
        signal,
      })
      .catch((e) => e);

    expect(error).toBe(reason);
  });

  it('cancels a download in progress with the abort reason and aborts the output', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/doc-id/result').replyWith(stalledBody(200));
    const output = collectingStream();
    const { signal, reason } = abortAfter(100);

    const error = await makeDeeplClient(server)
      .translateDocumentDownload(handle, output.stream, { signal })
      .catch((e) => e);

    expect(error).toBe(reason);
    expect(output.aborted).toBeDefined();
  });

  it('rejects translateDocumentDownload with the abort reason while an error body streams', async () => {
    const server = fakeServer();
    server.on('POST', '/v2/document/doc-id/result').replyWith(stalledBody(404));
    const { signal, reason } = abortAfter(100);

    const error = await makeDeeplClient(server)
      .translateDocumentDownload(handle, collectingStream().stream, { signal })
      .catch((e) => e);

    expect(error).toBe(reason);
  });

  it('rejects downloadTranslationMemoryExport with the abort reason while an error body streams', async () => {
    const server = fakeServer();
    server.on('GET', '/download').replyWith(stalledBody(403));
    const output = collectingStream();
    const { signal, reason } = abortAfter(100);

    const error = await makeDeeplClient(server)
      .downloadTranslationMemoryExport(
        {
          jobId: 'job-id',
          operation: 'export',
          product: 'translation_memory',
          results: [{ status: 'completed', downloadUrl: 'https://storage.example/download' }],
        },
        output.stream,
        { signal },
      )
      .catch((e) => e);

    expect(error).toBe(reason);
    expect(output.aborted).toBeDefined();
  });
});
