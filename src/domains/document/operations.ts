import { type BinaryInput, toBlob } from '../../core/binary.ts';
import { setExtraBodyParameters, toFormParameters } from '../../core/encoding.ts';
import { ArgumentError, DeepLError } from '../../core/errors.ts';
import type { HttpClient } from '../../core/http-client.ts';
import { parseResponse } from '../../core/json.ts';
import type { RequestOptions, WaitOptions } from '../../core/request-options.ts';
import type {
  SourceLanguageCodeInput,
  TargetLanguageCodeInput,
} from '../../shared/language-codes.ts';
import {
  buildTranslationBody,
  setStyleAndTranslationMemoryOptions,
} from '../../shared/translation.ts';
import { contentTypeOf } from './content-types.ts';
import { DocumentTranslationError } from './errors.ts';
import { parseDocumentHandle, parseDocumentStatus } from './parse.ts';
import type { DocumentHandle, DocumentStatus, DocumentTranslateOptions } from './types.ts';

/** The status is polled this often; the API's secondsRemaining is currently unreliable. */
const POLL_INTERVAL_MS = 5000;

function documentPath(handle: DocumentHandle): string {
  return `/v2/document/${encodeURIComponent(handle.documentId)}`;
}

function keyForm(handle: DocumentHandle): { form: URLSearchParams } {
  return { form: new URLSearchParams({ document_key: handle.documentKey }) };
}

/** The upload's form fields: languages, glossaries, style, memory, format and extras. */
function uploadFields(
  sourceLang: SourceLanguageCodeInput | null | undefined,
  targetLang: TargetLanguageCodeInput,
  options: DocumentTranslateOptions | undefined,
): URLSearchParams {
  const body = buildTranslationBody(
    sourceLang,
    targetLang,
    options?.formality,
    options?.glossary,
    options?.glossaryIds,
  );
  // Text translation detects the source language for a glossary; document translation with a
  // glossary requires sourceLang.
  const hasGlossary = body.glossary_id !== undefined || body.glossary_ids !== undefined;
  if (hasGlossary && (sourceLang === null || sourceLang === undefined)) {
    throw new ArgumentError('sourceLang is required if using a glossary');
  }
  setStyleAndTranslationMemoryOptions(body, options ?? {});
  const fields = toFormParameters(body);
  if (options?.outputFormat !== undefined) {
    fields.append('output_format', options.outputFormat);
  }
  if (options?.enableWatermark !== undefined) {
    // The API ignores '1'/'0' for this parameter; only 'true'/'false' take effect.
    fields.append('enable_watermark', String(options.enableWatermark));
  }
  setExtraBodyParameters(fields, options?.extraBodyParameters);
  return fields;
}

export async function translateDocumentUpload(
  http: HttpClient,
  input: BinaryInput,
  sourceLang: SourceLanguageCodeInput | null,
  targetLang: TargetLanguageCodeInput,
  options?: DocumentTranslateOptions,
): Promise<DocumentHandle> {
  const content = await toBlob(input, 'input');
  const filename = options?.filename ?? (input instanceof File ? input.name : undefined);
  if (filename === undefined) {
    throw new ArgumentError('options.filename must be specified unless the input is a File');
  }
  const form = new FormData();
  for (const [name, value] of uploadFields(sourceLang, targetLang, options)) {
    form.append(name, value);
  }
  form.append('file', new Blob([content], { type: contentTypeOf(filename) }), filename);

  const response = await http.request({
    method: 'POST',
    path: '/v2/document',
    body: { multipart: form },
    createsResource: true,
    signal: options?.signal,
  });
  return parseResponse(response, parseDocumentHandle);
}

export async function translateDocumentGetStatus(
  http: HttpClient,
  handle: DocumentHandle,
  options?: RequestOptions,
): Promise<DocumentStatus> {
  const content = await http.request({
    method: 'POST',
    path: documentPath(handle),
    body: keyForm(handle),
    signal: options?.signal,
  });
  return parseResponse(content, (body) => parseDocumentStatus(body, handle.documentId));
}

export async function translateDocumentWaitUntilDone(
  http: HttpClient,
  handle: DocumentHandle,
  options?: WaitOptions,
): Promise<DocumentStatus> {
  const { clock } = http;
  const timeoutMs = options?.timeoutMs;
  const deadline = timeoutMs !== undefined ? clock.now() + timeoutMs : undefined;
  let status = await translateDocumentGetStatus(http, handle, options);
  while (!status.done() && status.ok()) {
    let sleepMs = POLL_INTERVAL_MS;
    if (deadline !== undefined) {
      const remainingMs = deadline - clock.now();
      if (remainingMs <= 0) {
        throw new DeepLError(`Timeout of ${timeoutMs}ms exceeded for document translation`);
      }
      sleepMs = Math.min(sleepMs, remainingMs);
    }
    await clock.sleep(sleepMs, options?.signal);
    http.logger.info(`Rechecking document translation status after sleeping for ${sleepMs} ms.`);
    status = await translateDocumentGetStatus(http, handle, options);
  }
  if (!status.ok()) {
    throw new DeepLError(status.errorMessage || 'unknown error');
  }
  return status;
}

export async function translateDocumentDownload(
  http: HttpClient,
  handle: DocumentHandle,
  output: WritableStream<Uint8Array>,
  options?: RequestOptions,
): Promise<void> {
  let body: ReadableStream<Uint8Array>;
  try {
    body = await http.requestStream({
      method: 'POST',
      path: `${documentPath(handle)}/result`,
      body: keyForm(handle),
      errorContext: 'document-download',
      signal: options?.signal,
    });
  } catch (error) {
    await output.abort(error).catch(() => {});
    throw error;
  }
  // pipeTo aborts the output when the body fails, and rejects with the body's error.
  await body.pipeTo(output, options?.signal ? { signal: options.signal } : {});
}

export async function translateDocument(
  http: HttpClient,
  input: BinaryInput,
  output: WritableStream<Uint8Array>,
  sourceLang: SourceLanguageCodeInput | null,
  targetLang: TargetLanguageCodeInput,
  options?: DocumentTranslateOptions,
): Promise<DocumentStatus> {
  let handle: DocumentHandle | undefined;
  try {
    handle = await translateDocumentUpload(http, input, sourceLang, targetLang, options);
    const status = await translateDocumentWaitUntilDone(http, handle, {
      timeoutMs: options?.timeoutMs,
      signal: options?.signal,
    });
    await translateDocumentDownload(http, handle, output, { signal: options?.signal });
    return status;
  } catch (error) {
    // Caller cancellation is never wrapped.
    if (options?.signal?.aborted) throw error;
    const cause = error instanceof Error ? error : undefined;
    const message = `Error occurred while translating document: ${cause?.message || error}`;
    throw new DocumentTranslationError(message, handle, cause);
  }
}
