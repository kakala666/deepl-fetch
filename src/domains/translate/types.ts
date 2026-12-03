import type { BaseRequestOptions } from '../../core/request-options.ts';
import type {
  GlossaryRef,
  StyleProfileRef,
  StyleRuleRef,
  TranslationMemoryRef,
} from '../../shared/ids.ts';
import type { SourceLanguageCode } from '../../shared/language-codes.ts';
import type {
  Formality,
  ModelType,
  SentenceSplittingMode,
  TagHandlingMode,
  TagHandlingVersion,
  TagList,
} from '../../shared/translation.ts';

/** Options that can be specified when translating text. */
export interface TranslateTextOptions extends BaseRequestOptions {
  /**
   * Specifies how input translation text should be split into sentences.
   * - '1': Input translation text will be split into sentences using both newlines and
   *   punctuation, this is the default behaviour.
   * - '0' or 'off': Input translation text will not be split into sentences. This is advisable
   *   for applications where each input translation text is only one sentence.
   * - 'nonewlines': Input translation text will be split into sentences using only punctuation
   *   but not newlines.
   */
  splitSentences?: SentenceSplittingMode;

  /** Set to true to prevent the translation engine from correcting some formatting aspects, and
   * instead leave the formatting unchanged, default is false. */
  preserveFormatting?: boolean;

  /** Controls whether translations should lean toward formal or informal language. */
  formality?: Formality;

  /**
   * Specifies the ID of a glossary to use with translation, or the given v2 glossary or
   * multilingual glossary (GlossaryInfo or MultilingualGlossaryInfo).
   *
   * Cannot be combined with `glossaryIds`.
   */
  glossary?: GlossaryRef;

  /**
   * Specifies the IDs of up to 5 glossaries to use with translation. Glossaries are applied in
   * the order given, with the first matching term taking precedence. Accepts glossary ID
   * strings, GlossaryInfo, or MultilingualGlossaryInfo objects (the `.glossaryId` is extracted).
   *
   * Without `sourceLang`, DeepL detects the source language and uses the glossary's dictionary
   * for the detected language pair. Cannot be combined with the singular `glossary` option.
   */
  glossaryIds?: GlossaryRef[];

  /**
   * Specifies the ID of a style rule to use with translation, or a StyleRuleInfo object as
   * returned by getAllStyleRules().
   */
  styleRule?: StyleRuleRef;

  /**
   * Specifies the ID of a style profile to use with translation, or a StyleProfile object as
   * returned by getStyleProfile(). The style profile applies its linked glossaries, style rule
   * lists and translation memories; a component that does not fit the language pair is left
   * out. Cannot be combined with the glossary, style rule, translation memory or custom
   * instructions options; the API rejects such requests.
   */
  styleProfile?: StyleProfileRef;

  /**
   * Specifies the ID of a translation memory to use with translation, or a
   * TranslationMemoryInfo object as returned by listTranslationMemories().
   */
  translationMemory?: TranslationMemoryRef;

  /** Specifies the minimum similarity threshold (0 to 100) for translation memory matches. */
  translationMemoryThreshold?: number;

  /** Type of tags to parse before translation, options are 'html' and 'xml'. */
  tagHandling?: TagHandlingMode;

  /** Version of tag handling to use, options are 'v1' and 'v2'. */
  tagHandlingVersion?: TagHandlingVersion;

  /** Set to false to disable automatic tag detection, default is true. */
  outlineDetection?: boolean;

  /**
   * Specifies additional context to influence translations, that is not translated itself.
   * Characters in the `context` parameter are not counted toward billing.
   * See the API documentation for more information and example usage.
   */
  context?: string;

  /** Type of translation model to use. */
  modelType?: ModelType;

  /** List of XML tags that should be used to split text into sentences. */
  splittingTags?: TagList;

  /** List of XML tags that should not be used to split text into sentences. */
  nonSplittingTags?: TagList;

  /** List of XML tags containing content that should not be translated. */
  ignoreTags?: TagList;

  /**
   * List of custom instructions to guide the translation. Maximum 10 instructions,
   * each with a maximum length of 300 characters.
   */
  customInstructions?: string[];
}

/** Holds the result of a text translation request. */
export interface TextResult {
  /** String containing the translated text. */
  readonly text: string;
  /** Language code of the detected source language. */
  readonly detectedSourceLang: SourceLanguageCode;
  /** Number of characters billed for this text. */
  readonly billedCharacters: number;
  /** The translation model type used, if available. */
  readonly modelTypeUsed?: string;
  /** The tag handling version used, present when tag handling was requested. */
  readonly tagHandlingVersion?: TagHandlingVersion;
}
