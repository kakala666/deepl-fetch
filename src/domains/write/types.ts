import type { BaseRequestOptions } from '../../core/request-options.ts';
import type { SourceLanguageCode } from '../../shared/language-codes.ts';

/** Options that can be specified when rephrasing text with `rephraseText()`. */
export interface RephraseTextOptions extends BaseRequestOptions {
  /** Writing style of the rephrased text, see `WritingStyle`. Cannot be combined with `tone`. */
  writingStyle?: string;
  /** Tone of the rephrased text, see `WritingTone`. Cannot be combined with `writingStyle`. */
  tone?: string;
}

/** Options that can be specified when correcting text with `correctText()`. */
export type CorrectTextOptions = BaseRequestOptions;

/** Holds the result of a text rephrasing or correction request. */
export interface WriteResult {
  /** String containing the improved text. */
  readonly text: string;
  /** Language code of the detected source language. */
  readonly detectedSourceLang: SourceLanguageCode;
  /** Language code of the target language from the request. */
  readonly targetLang: string;
}
