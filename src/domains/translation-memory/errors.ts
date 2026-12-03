import { DeepLError } from '../../core/errors.ts';
import type { TranslationMemoryJob } from './types.ts';

/**
 * Thrown by importTranslationMemory() and exportTranslationMemory() (and their file path
 * versions in deepl-fetch/fs) for any failure except caller cancellation. The cause is in
 * `error`; `httpStatusCode` and `shouldRetry` are copied from it when it is a DeepLError.
 */
export class TranslationMemoryJobError extends DeepLError {
  /**
   * ID of the import or export job, set as soon as the job was created; undefined if the
   * failure happened before. Pass it to getTranslationMemoryJob() or
   * waitUntilTranslationMemoryJobDone() to resume.
   */
  readonly jobId?: string;

  /**
   * The last job status the helper fetched; undefined before the first status check, e.g. when
   * the upload of an import fails.
   */
  readonly job?: TranslationMemoryJob;

  constructor(message: string, jobId?: string, job?: TranslationMemoryJob, error?: Error) {
    super(message, error);
    this.jobId = jobId;
    this.job = job;
    if (error instanceof DeepLError) {
      if (error.httpStatusCode !== undefined) this.httpStatusCode = error.httpStatusCode;
      this.shouldRetry = error.shouldRetry;
    }
  }
}

/** Wraps an error of an import or export helper; caller cancellation is passed through. */
export function toTranslationMemoryJobError(
  error: unknown,
  jobId: string | undefined,
  job: TranslationMemoryJob | undefined,
  signal: AbortSignal | undefined,
): unknown {
  if (signal?.aborted || error instanceof TranslationMemoryJobError) return error;
  const cause = error instanceof Error ? error : undefined;
  return new TranslationMemoryJobError(cause?.message ?? String(error), jobId, job, cause);
}
