import { type BinaryInput, toBlob } from '../../core/binary.ts';
import { mergeExtraBodyParameters } from '../../core/encoding.ts';
import { ArgumentError, DeepLError } from '../../core/errors.ts';
import type { HttpClient } from '../../core/http-client.ts';
import { parseResponse } from '../../core/json.ts';
import type { RequestOptions, WaitOptions } from '../../core/request-options.ts';
import { extractTranslationMemoryId, type TranslationMemoryRef } from '../../shared/ids.ts';
import { toTranslationMemoryJobError } from './errors.ts';
import {
  parseTranslationMemoryExport,
  parseTranslationMemoryImport,
  parseTranslationMemoryInfo,
  parseTranslationMemoryInfoList,
  parseTranslationMemoryJob,
  parseTranslationMemorySegments,
} from './parse.ts';
import type {
  CreateTranslationMemoryImportOptions,
  ImportTranslationMemoryOptions,
  TranslationMemoryExport,
  TranslationMemoryImport,
  TranslationMemoryInfo,
  TranslationMemoryJob,
  TranslationMemorySegments,
  TranslationMemorySegmentsOptions,
} from './types.ts';

/**
 * The clients of the translation memory operations: `api` for the DeepL API, and `storage` for
 * the pre-signed storage URLs of uploads and downloads. The storage client never holds the auth
 * key or custom headers, so it cannot leak them to the storage.
 */
export interface TranslationMemoryClients {
  api: HttpClient;
  storage: HttpClient;
}

/** A job that downloadTranslationMemoryExport() can read the download URL from. */
export type ExportJob = Omit<TranslationMemoryJob, 'done' | 'ok' | 'creationTime' | 'updatedTime'>;

const POLL_INTERVAL_MS = 5000;

function memoryPath(translationMemory: TranslationMemoryRef): string {
  const id = extractTranslationMemoryId(translationMemory);
  return `/v3/translation_memories/${encodeURIComponent(id)}`;
}

export async function listTranslationMemories(
  http: HttpClient,
  page?: number,
  pageSize?: number,
  options?: RequestOptions,
): Promise<TranslationMemoryInfo[]> {
  const query = new URLSearchParams();
  if (page !== undefined) query.append('page', String(page));
  if (pageSize !== undefined) query.append('page_size', String(pageSize));
  const content = await http.request({
    method: 'GET',
    path: '/v3/translation_memories',
    query,
    signal: options?.signal,
  });
  return parseResponse(content, parseTranslationMemoryInfoList);
}

export async function getTranslationMemory(
  http: HttpClient,
  translationMemory: TranslationMemoryRef,
  options?: RequestOptions,
): Promise<TranslationMemoryInfo> {
  const content = await http.request({
    method: 'GET',
    path: memoryPath(translationMemory),
    signal: options?.signal,
  });
  return parseResponse(content, parseTranslationMemoryInfo);
}

export async function listTranslationMemorySegments(
  http: HttpClient,
  translationMemory: TranslationMemoryRef,
  options?: TranslationMemorySegmentsOptions,
): Promise<TranslationMemorySegments> {
  const path = `${memoryPath(translationMemory)}/segments`;
  const query = new URLSearchParams();
  if (options?.pageSize !== undefined) query.append('page_size', String(options.pageSize));
  if (options?.pageCursor !== undefined) query.append('page_cursor', options.pageCursor);
  if (options?.filterText !== undefined) query.append('filter_text', options.filterText);
  if (options?.filterCaseSensitive !== undefined) {
    query.append('filter_case_sensitive', String(options.filterCaseSensitive).toLowerCase());
  }
  const content = await http.request({ method: 'GET', path, query, signal: options?.signal });
  return parseResponse(content, parseTranslationMemorySegments);
}

export async function deleteTranslationMemory(
  http: HttpClient,
  translationMemory: TranslationMemoryRef,
  options?: RequestOptions,
): Promise<void> {
  await http.request({
    method: 'DELETE',
    path: memoryPath(translationMemory),
    signal: options?.signal,
  });
}

export async function createTranslationMemoryImport(
  http: HttpClient,
  fileName: string,
  contentLength: number,
  options?: CreateTranslationMemoryImportOptions,
): Promise<TranslationMemoryImport> {
  if (!fileName) {
    throw new ArgumentError('fileName must not be empty');
  }
  if (!(contentLength > 0)) {
    throw new ArgumentError('contentLength must be greater than 0');
  }
  const sourceFile: Record<string, unknown> = {
    file_name: fileName,
    content_length: contentLength,
  };
  if (options?.contentType !== undefined) sourceFile.content_type = options.contentType;
  const body: Record<string, unknown> = { source_file: sourceFile };
  if (options?.displayName !== undefined) {
    body.parameters = { display_name: options.displayName };
  }
  const content = await http.request({
    method: 'POST',
    path: '/v3/translation_memories/import',
    body: { json: mergeExtraBodyParameters(body, options?.extraBodyParameters) },
    createsResource: true,
    signal: options?.signal,
  });
  return parseResponse(content, parseTranslationMemoryImport);
}

export async function uploadTranslationMemoryFile(
  storage: HttpClient,
  translationMemoryImport: string | TranslationMemoryImport,
  content: BinaryInput,
  contentType = 'application/xml',
  options?: RequestOptions,
): Promise<void> {
  const uploadUrl =
    typeof translationMemoryImport === 'string'
      ? translationMemoryImport
      : translationMemoryImport.uploadUrl;
  if (!uploadUrl) {
    throw new ArgumentError('uploadUrl must not be empty');
  }
  await storage.request({
    method: 'PUT',
    path: uploadUrl,
    body: { raw: await toBlob(content, 'content'), contentType },
    errorContext: { storageAction: 'Error uploading translation memory file' },
    signal: options?.signal,
  });
}

export async function createTranslationMemoryExport(
  http: HttpClient,
  translationMemory: TranslationMemoryRef,
  options?: RequestOptions,
): Promise<TranslationMemoryExport> {
  const { status, content } = await http.requestWithStatus({
    method: 'POST',
    path: `${memoryPath(translationMemory)}/export`,
    createsResource: true,
    signal: options?.signal,
  });
  // 200 means the API reused a previously completed export, 202 that it started a new one.
  return parseResponse(content, (body) => parseTranslationMemoryExport(body, status === 200));
}

export async function getTranslationMemoryJob(
  http: HttpClient,
  job: string | TranslationMemoryJob,
  options?: RequestOptions,
): Promise<TranslationMemoryJob> {
  const jobId = typeof job === 'string' ? job : job?.jobId;
  if (!jobId) {
    throw new ArgumentError('jobId must not be empty');
  }
  const content = await http.request({
    method: 'GET',
    path: `/v3/translation_memories/jobs/${encodeURIComponent(jobId)}`,
    signal: options?.signal,
  });
  return parseResponse(content, parseTranslationMemoryJob);
}

export async function waitUntilTranslationMemoryJobDone(
  http: HttpClient,
  job: string | TranslationMemoryJob,
  options?: WaitOptions | number,
  onStatus?: (job: TranslationMemoryJob) => void,
): Promise<TranslationMemoryJob> {
  const { clock } = http;
  const timeoutMs = typeof options === 'number' ? options : options?.timeoutMs;
  const signal = typeof options === 'number' ? undefined : options?.signal;
  const deadline = timeoutMs !== undefined ? clock.now() + timeoutMs : undefined;
  let current = await getTranslationMemoryJob(http, job, { signal });
  onStatus?.(current);
  while (!current.done() && current.ok()) {
    let sleepMs = POLL_INTERVAL_MS;
    if (deadline !== undefined) {
      const remainingMs = deadline - clock.now();
      if (remainingMs <= 0) {
        throw new DeepLError(`Timeout of ${timeoutMs}ms exceeded for translation memory job`);
      }
      sleepMs = Math.min(sleepMs, remainingMs);
    }
    await clock.sleep(sleepMs, signal);
    http.logger.info(`Rechecking translation memory job status after sleeping for ${sleepMs} ms.`);
    current = await getTranslationMemoryJob(http, current.jobId, { signal });
    onStatus?.(current);
  }
  if (!current.ok()) {
    throw new DeepLError(current.result?.errorMessage || `Job ${current.status}`);
  }
  return current;
}

export async function downloadTranslationMemoryExport(
  storage: HttpClient,
  job: ExportJob,
  output: WritableStream<Uint8Array>,
  options?: RequestOptions,
): Promise<void> {
  const downloadUrl = job.results[0]?.downloadUrl;
  if (!downloadUrl) {
    throw new DeepLError(
      'translation memory export job has no download URL; it may not have completed yet',
    );
  }
  let body: ReadableStream<Uint8Array>;
  try {
    // Streamed: a TMX export can be large, and may hold bytes that are not valid UTF-8.
    body = await storage.requestStream({
      method: 'GET',
      path: downloadUrl,
      errorContext: { storageAction: 'Error downloading translation memory export' },
      signal: options?.signal,
    });
  } catch (error) {
    await output.abort(error).catch(() => {});
    throw error;
  }
  await body.pipeTo(output, options?.signal ? { signal: options.signal } : {});
}

export async function importTranslationMemory(
  clients: TranslationMemoryClients,
  input: BinaryInput,
  options?: ImportTranslationMemoryOptions,
): Promise<TranslationMemoryJob> {
  let jobId: string | undefined;
  let job: TranslationMemoryJob | undefined;
  try {
    const content = await toBlob(input, 'input');
    const fileName =
      options?.fileName ?? (input instanceof File ? input.name : undefined) ?? options?.displayName;
    if (!fileName) {
      throw new ArgumentError(
        'options.fileName or options.displayName must be specified unless the input is a File',
      );
    }
    const created = await createTranslationMemoryImport(clients.api, fileName, content.size, {
      displayName: options?.displayName,
      contentType: options?.contentType,
      extraBodyParameters: options?.extraBodyParameters,
      signal: options?.signal,
    });
    jobId = created.jobId;
    await uploadTranslationMemoryFile(
      clients.storage,
      created,
      content,
      options?.contentType ?? 'application/xml',
      { signal: options?.signal },
    );
    return await waitUntilTranslationMemoryJobDone(clients.api, created.jobId, options, (s) => {
      job = s;
    });
  } catch (error) {
    throw toTranslationMemoryJobError(error, jobId, job, options?.signal);
  }
}

export async function exportTranslationMemory(
  clients: TranslationMemoryClients,
  translationMemory: TranslationMemoryRef,
  output: WritableStream<Uint8Array>,
  options?: WaitOptions,
): Promise<TranslationMemoryJob> {
  let jobId: string | undefined;
  let job: TranslationMemoryJob | undefined;
  try {
    const created = await createTranslationMemoryExport(clients.api, translationMemory, options);
    jobId = created.jobId;
    const completed = await waitUntilTranslationMemoryJobDone(
      clients.api,
      created.jobId,
      options,
      (s) => {
        job = s;
      },
    );
    await downloadTranslationMemoryExport(clients.storage, completed, output, options);
    return completed;
  } catch (error) {
    throw toTranslationMemoryJobError(error, jobId, job, options?.signal);
  }
}
