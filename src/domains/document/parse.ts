import type { DocumentHandle, DocumentStatus, DocumentStatusCode } from './types.ts';

interface DocumentStatusApiResponse {
  document_id?: unknown;
  status: string;
  seconds_remaining?: number;
  billed_characters?: number;
  error_message?: string;
}

class DocumentStatusImpl implements DocumentStatus {
  readonly secondsRemaining?: number;
  readonly billedCharacters?: number;
  readonly errorMessage?: string;

  constructor(
    readonly status: DocumentStatusCode | (string & Record<never, never>),
    readonly documentId: string,
    obj: DocumentStatusApiResponse,
  ) {
    this.secondsRemaining = obj.seconds_remaining;
    this.billedCharacters = obj.billed_characters;
    this.errorMessage = obj.error_message;
  }

  ok(): boolean {
    // Unknown statuses count as not failed, so polling continues through them.
    return this.status !== 'error';
  }

  done(): boolean {
    return this.status === 'done';
  }
}

export function parseDocumentHandle(body: unknown): DocumentHandle {
  const obj = body as { document_id: string; document_key: string };
  return { documentId: obj.document_id, documentKey: obj.document_key };
}

/** Parses a status; `documentId` is used when the response does not contain one. */
export function parseDocumentStatus(body: unknown, documentId: string): DocumentStatus {
  const obj = body as DocumentStatusApiResponse;
  const id = typeof obj.document_id === 'string' ? obj.document_id : documentId;
  return new DocumentStatusImpl(obj.status, id, obj);
}
