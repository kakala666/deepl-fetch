import type {
  BaseRequestOptions,
  RequestOptions,
  WaitOptions,
} from '../../core/request-options.ts';

export type { TranslationMemoryInfo } from '../../shared/resources.ts';

/** A target-language translation attached to a translation memory source segment. */
export interface TranslationMemoryTargetSegment {
  readonly targetSegmentId: string;
  readonly targetLanguage: string;
  readonly targetText: string;
  readonly creationTime?: Date;
  readonly updatedTime?: Date;
  readonly lastUsedTime?: Date;
}

/** A source segment of a translation memory and its translations. */
export interface TranslationMemorySegment {
  readonly sourceSegmentId: string;
  readonly sourceText: string;
  readonly targets: TranslationMemoryTargetSegment[];
  readonly creationTime?: Date;
  readonly updatedTime?: Date;
  readonly lastUsedTime?: Date;
}

/** One page of translation memory segments. */
export interface TranslationMemorySegments {
  readonly segments: TranslationMemorySegment[];
  /**
   * Total number of segments stored in the translation memory. This is translation-memory-level
   * metadata and is not reduced by filterText.
   */
  readonly segmentCount: number;
  /** Opaque cursor to pass as pageCursor to fetch the next page, or undefined on the last page. */
  readonly nextPageCursor?: string;
}

/** Options for listing the segments of a translation memory. */
export interface TranslationMemorySegmentsOptions extends RequestOptions {
  /** Maximum segments per page (1-100, defaults to 50). */
  pageSize?: number;
  /** Cursor from a previous response; omit on the first call. */
  pageCursor?: string;
  /** Substring filter across source and target text, at least 2 characters. */
  filterText?: string;
  /** Whether filterText is case-sensitive, defaults to false. */
  filterCaseSensitive?: boolean;
}

/**
 * A newly created translation memory import job. The TMX file must be uploaded to uploadUrl
 * before expiresAt; processing starts automatically once the upload is detected.
 */
export interface TranslationMemoryImport {
  readonly jobId: string;
  readonly uploadUrl: string;
  readonly expiresAt?: Date;
}

/** A translation memory export job. */
export interface TranslationMemoryExport {
  readonly jobId: string;
  readonly translationMemoryId?: string;
  /** True if the API reused a previously completed export instead of starting a new one. */
  readonly reusedExisting: boolean;
}

/**
 * Status of a translation memory import or export job, one of 'awaiting_input', 'processing',
 * 'completed', 'failed' or 'expired'.
 */
export type TranslationMemoryJobStatus =
  | 'awaiting_input'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'expired';

/** The outcome of a translation memory import or export job. */
export interface TranslationMemoryJobResult {
  /** One of TranslationMemoryJobStatus, or a status this library does not know yet. */
  readonly status: TranslationMemoryJobStatus | (string & Record<never, never>);
  /** Human-readable action the caller must take, set while the job waits on the caller. */
  readonly requiredAction?: string;
  /** Download URL of the exported TMX file, set once an export completes. */
  readonly downloadUrl?: string;
  readonly expiresAt?: Date;
  /** Error description, set when the job failed. */
  readonly errorMessage?: string;
  /** ID of the translation memory created by a completed import. */
  readonly translationMemoryId?: string;
  /** Number of segments an import skipped. */
  readonly skippedSegmentCount?: number;
}

/** Status of a translation memory import or export job. */
export interface TranslationMemoryJob {
  readonly jobId: string;
  readonly operation: 'import' | 'export';
  readonly product: string;
  /** Results of the job; the API returns exactly one. */
  readonly results: TranslationMemoryJobResult[];
  /** Time the job was created. */
  readonly creationTime: Date;
  /** Time the job was last updated. */
  readonly updatedTime: Date;
  /** Translation memory an export job reads from. */
  readonly translationMemoryId?: string;
  /** Display name an import job assigns to the new translation memory. */
  readonly displayName?: string;
  /** MIME type declared for an import job's file. */
  readonly sourceContentType?: string;
  /** Size in bytes declared for an import job's file. */
  readonly sourceContentLength?: number;
  /** The entry of results (the API returns exactly one), or undefined if there is none. */
  readonly result?: TranslationMemoryJobResult;
  /** Status of result, or undefined if there is no result. */
  readonly status?: TranslationMemoryJobStatus | (string & Record<never, never>);
  /** True if the job completed successfully (status is 'completed'), otherwise false. */
  done(): boolean;
  /**
   * True if the job has not failed (status is not 'failed' or 'expired'), otherwise false. Note
   * that while the job is in progress, this returns true.
   */
  ok(): boolean;
}

/** Options for {@link DeepLClient.createTranslationMemoryImport}. */
export interface CreateTranslationMemoryImportOptions extends BaseRequestOptions {
  /** MIME type of the file, sent as source_file.content_type; the API defaults to 'application/xml'. */
  contentType?: string;
  /** Name of the resulting translation memory; the API defaults to the file name. */
  displayName?: string;
}

/** Options for {@link DeepLClient.importTranslationMemory}. */
export interface ImportTranslationMemoryOptions
  extends CreateTranslationMemoryImportOptions,
    WaitOptions {
  /**
   * File name sent to the API. Defaults to the name of a File input, or else to displayName;
   * one of them is required.
   */
  fileName?: string;
}
