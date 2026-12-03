import type {
  TranslationMemoryExport,
  TranslationMemoryImport,
  TranslationMemoryInfo,
  TranslationMemoryJob,
  TranslationMemoryJobResult,
  TranslationMemorySegments,
} from './types.ts';

interface TranslationMemoryInfoApiResponse {
  translation_memory_id: string;
  name: string;
  source_language: string;
  target_languages: string[];
  segment_count: number;
  creation_time?: string | null;
  updated_time?: string | null;
}

interface SegmentTimes {
  creation_time?: string;
  updated_time?: string;
  last_used_time?: string;
}

interface TranslationMemorySegmentsApiResponse {
  segments?: (SegmentTimes & {
    source_segment_id: string;
    source_text: string;
    targets?: (SegmentTimes & {
      target_segment_id: string;
      target_language: string;
      target_text: string;
    })[];
  })[];
  segment_count?: number;
  next_page_cursor?: string;
}

interface TranslationMemoryJobApiResponse {
  job_id: string;
  product?: string;
  operation?: string;
  creation_time?: string;
  updated_time?: string;
  source_file?: { content_type?: string; content_length?: number };
  parameters?: { translation_memory_id?: string; display_name?: string };
  results?: {
    status?: string;
    status_metadata?: { required_action?: string };
    download_url?: string;
    expires_at?: string;
    error?: { message?: string };
    translation_memory_id?: string;
    skipped_segment_count?: number;
  }[];
}

/** An optional timestamp; undefined if it is absent or unparseable. */
function optionalTimestamp(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function times(obj: SegmentTimes) {
  return {
    creationTime: optionalTimestamp(obj.creation_time),
    updatedTime: optionalTimestamp(obj.updated_time),
    lastUsedTime: optionalTimestamp(obj.last_used_time),
  };
}

function toTranslationMemoryInfo(tm: TranslationMemoryInfoApiResponse): TranslationMemoryInfo {
  return {
    translationMemoryId: tm.translation_memory_id,
    name: tm.name,
    sourceLanguage: tm.source_language,
    targetLanguages: tm.target_languages,
    segmentCount: tm.segment_count,
    creationTime: optionalTimestamp(tm.creation_time),
    updatedTime: optionalTimestamp(tm.updated_time),
  };
}

export function parseTranslationMemoryInfo(body: unknown): TranslationMemoryInfo {
  return toTranslationMemoryInfo(body as TranslationMemoryInfoApiResponse);
}

export function parseTranslationMemoryInfoList(body: unknown): TranslationMemoryInfo[] {
  const obj = body as { translation_memories: TranslationMemoryInfoApiResponse[] };
  return obj.translation_memories.map(toTranslationMemoryInfo);
}

export function parseTranslationMemorySegments(body: unknown): TranslationMemorySegments {
  const obj = body as TranslationMemorySegmentsApiResponse;
  return {
    segments: (obj.segments ?? []).map((segment) => ({
      sourceSegmentId: segment.source_segment_id,
      sourceText: segment.source_text,
      ...times(segment),
      targets: (segment.targets ?? []).map((target) => ({
        targetSegmentId: target.target_segment_id,
        targetLanguage: target.target_language,
        targetText: target.target_text,
        ...times(target),
      })),
    })),
    segmentCount: obj.segment_count ?? 0,
    nextPageCursor: obj.next_page_cursor,
  };
}

export function parseTranslationMemoryImport(body: unknown): TranslationMemoryImport {
  const obj = body as { job_id: string; upload_url: string; expires_at?: string };
  return {
    jobId: obj.job_id,
    uploadUrl: obj.upload_url,
    expiresAt: optionalTimestamp(obj.expires_at),
  };
}

/** reusedExisting: whether the API answered 200 (reused an export) rather than 202 (started one). */
export function parseTranslationMemoryExport(
  body: unknown,
  reusedExisting: boolean,
): TranslationMemoryExport {
  const obj = body as { job_id: string; parameters?: { translation_memory_id?: string } };
  return {
    jobId: obj.job_id,
    translationMemoryId: obj.parameters?.translation_memory_id,
    reusedExisting,
  };
}

export function parseTranslationMemoryJob(body: unknown): TranslationMemoryJob {
  const obj = body as TranslationMemoryJobApiResponse;
  const results: TranslationMemoryJobResult[] = (obj.results ?? []).map((result) => ({
    status: result.status ?? '',
    requiredAction: result.status_metadata?.required_action,
    downloadUrl: result.download_url,
    expiresAt: optionalTimestamp(result.expires_at),
    errorMessage: result.error?.message,
    translationMemoryId: result.translation_memory_id,
    skippedSegmentCount: result.skipped_segment_count,
  }));
  const result = results[0];
  const status = result?.status;
  return {
    jobId: obj.job_id,
    operation: (obj.operation ?? '') as 'import' | 'export',
    product: obj.product ?? 'translation_memory',
    results,
    creationTime: optionalTimestamp(obj.creation_time) ?? new Date(Number.NaN),
    updatedTime: optionalTimestamp(obj.updated_time) ?? new Date(Number.NaN),
    translationMemoryId: obj.parameters?.translation_memory_id,
    displayName: obj.parameters?.display_name,
    sourceContentType: obj.source_file?.content_type,
    sourceContentLength: obj.source_file?.content_length,
    result,
    status,
    done: () => status === 'completed',
    ok: () => status !== 'failed' && status !== 'expired',
  };
}
