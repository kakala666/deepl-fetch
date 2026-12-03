import { DeepLError } from '../../core/errors.ts';
import type { DocumentHandle } from './types.ts';

/**
 * Thrown by translateDocument() for any failure except caller cancellation. The cause is in
 * `error`; `httpStatusCode` and `shouldRetry` are copied from it when it is a DeepLError.
 */
export class DocumentTranslationError extends DeepLError {
  /** The handle of the uploaded document, to recover it; undefined if the upload failed. */
  declare readonly documentHandle?: DocumentHandle;

  constructor(message: string, handle?: DocumentHandle, error?: Error) {
    super(message, error);
    if (handle !== undefined) {
      Object.defineProperty(this, 'documentHandle', { value: handle, enumerable: true });
    }
    if (error instanceof DeepLError) {
      if (error.httpStatusCode !== undefined) this.httpStatusCode = error.httpStatusCode;
      this.shouldRetry = error.shouldRetry;
    }
  }
}
