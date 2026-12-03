import type { BaseRequestOptions } from '../../core/request-options.ts';
import type {
  GlossaryRef,
  StyleProfileRef,
  StyleRuleRef,
  TranslationMemoryRef,
} from '../../shared/ids.ts';
import type { Formality } from '../../shared/translation.ts';

/** Handle to an in-progress document translation. */
export interface DocumentHandle {
  /** ID of associated document request. */
  readonly documentId: string;
  /** Key of associated document request. */
  readonly documentKey: string;
}

export type DocumentStatusCode = 'queued' | 'translating' | 'error' | 'done';

/** Status of a document translation request. */
export interface DocumentStatus {
  /** ID of the document. */
  readonly documentId: string;
  /**
   * One of the status values defined in DocumentStatusCode, or a status this library does not
   * know yet.
   */
  readonly status: DocumentStatusCode | (string & Record<never, never>);
  /** Estimated time until document translation completes in seconds, or undefined if unknown. */
  readonly secondsRemaining?: number;
  /**
   * Number of characters billed for this document, or undefined if unknown or before
   * translation is complete.
   */
  readonly billedCharacters?: number;
  /** A short description of the error, or undefined if no error has occurred. */
  readonly errorMessage?: string;
  /**
   * True if no error has occurred (status is not `'error'`), otherwise false. Note that while
   * the document translation is in progress, this returns true.
   */
  ok(): boolean;
  /** True if the document translation completed successfully, otherwise false. */
  done(): boolean;
}

/** Options that can be specified when translating documents. */
export interface DocumentTranslateOptions extends BaseRequestOptions {
  /** Controls whether translations should lean toward formal or informal language. */
  formality?: Formality;

  /**
   * Specifies the ID of a glossary to use with translation, or the given v2 glossary or
   * multilingual glossary. Requires `sourceLang`. Cannot be combined with `glossaryIds`.
   */
  glossary?: GlossaryRef;

  /**
   * Specifies the IDs of up to 5 glossaries to use with translation. Glossaries are applied in
   * the order given, with the first matching term taking precedence. Accepts glossary ID
   * strings, GlossaryInfo, or MultilingualGlossaryInfo objects (the `.glossaryId` is extracted).
   * Requires `sourceLang` to be set. Cannot be combined with the singular `glossary` option.
   */
  glossaryIds?: GlossaryRef[];

  /**
   * Specifies the ID of a style rule to use with translation, or a StyleRuleInfo object as
   * returned by getAllStyleRules().
   */
  styleRule?: StyleRuleRef;

  /**
   * Specifies the ID of a style profile to use with translation, or a StyleProfile object as
   * returned by getStyleProfile(). Cannot be combined with the glossary, style rule or
   * translation memory options; the API rejects such requests. A style profile that does not
   * exist fails the document translation with a DocumentTranslationError.
   */
  styleProfile?: StyleProfileRef;

  /**
   * Specifies the ID of a translation memory to use with translation, or a
   * TranslationMemoryInfo object as returned by listTranslationMemories().
   */
  translationMemory?: TranslationMemoryRef;

  /** Specifies the minimum similarity threshold (0 to 100) for translation memory matches. */
  translationMemoryThreshold?: number;

  /**
   * File name including extension, sent with the upload; the API uses its extension to detect
   * the document type. Required unless the input is a File, whose name is used by default.
   */
  filename?: string;

  /**
   * File extension of the desired format of the translated document, for example `'docx'`.
   * If unspecified, the translated document has the same format as the input document.
   */
  outputFormat?: string;

  /**
   * Set to `true` to add a "Translated by DeepL" watermark to the translated document. Only
   * supported for `docx` and `pdf` output; the API ignores it for other output formats.
   */
  enableWatermark?: boolean;

  /**
   * Used by `translateDocument()` only: maximum time in milliseconds to wait for the document
   * translation between upload and download. When it expires, `translateDocument()` rejects
   * with a DocumentTranslationError. If unset, it waits without limit.
   */
  timeoutMs?: number;
}
