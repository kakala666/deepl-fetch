import type { RequestOptions } from '../../core/request-options.ts';
import type {
  LanguageCode,
  SourceGlossaryLanguageCode,
  TargetGlossaryLanguageCode,
} from '../../shared/language-codes.ts';

/** Information about a language supported by DeepL translator. */
export interface Language {
  /** Name of the language in English. */
  readonly name: string;
  /**
   * Language code according to ISO 639-1, for example 'en'. Some target languages also include
   * the regional variant according to ISO 3166-1, for example 'en-US'.
   */
  readonly code: LanguageCode;
  /**
   * Only defined for target languages. If defined, specifies whether the formality option is
   * available for this target language.
   */
  readonly supportsFormality?: boolean;
}

/** Information about a pair of languages supported for DeepL glossaries. */
export interface GlossaryLanguagePair {
  /** The code of the source language. */
  readonly sourceLang: SourceGlossaryLanguageCode;
  /** The code of the target language. */
  readonly targetLang: TargetGlossaryLanguageCode;
}

/** A feature of a DeepL API resource, as returned by `DeepLClient.getLanguageResources()`. */
export interface ResourceFeature {
  /** Feature identifier, matching the feature keys reported per language, e.g. 'glossary'. */
  readonly name: string;
  /** If true, the source language must support this feature. False when the API omits it. */
  readonly needsSourceSupport: boolean;
  /** If true, the target language must support this feature. False when the API omits it. */
  readonly needsTargetSupport: boolean;
}

/**
 * A DeepL API resource and the features it supports, as returned by
 * `DeepLClient.getLanguageResources()`.
 */
export interface LanguageResource {
  /** Resource identifier, e.g. 'translate_text' or 'glossary'. */
  readonly name: string;
  /** Features supported by this resource, keyed by feature name. */
  readonly features: Record<string, ResourceFeature>;
}

/**
 * DeepL API resource that languages can be queried for with `DeepLClient.getLanguagesForResource()`.
 * Any other string is accepted and sent unchanged, e.g. a resource the API adds later.
 */
export type LanguageResourceName =
  | 'translate_text'
  | 'translate_document'
  | 'glossary'
  | 'voice'
  | 'write'
  | 'style_rules'
  | 'translation_memory'
  | (string & Record<never, never>);

/**
 * Additional languages and features to include in the `DeepLClient.getLanguagesForResource()` response:
 * - 'beta': languages and features in beta, in addition to stable ones.
 * - 'external': features that rely on third-party service providers.
 * Any other string is accepted and sent unchanged.
 */
export type LanguageInclude = 'beta' | 'external' | (string & Record<never, never>);

/** Options for `DeepLClient.getLanguagesForResource()`. */
export interface GetLanguagesForResourceOptions extends RequestOptions {
  /** Additional languages and features to include. By default only stable ones are returned. */
  include?: LanguageInclude[];
}

/**
 * Support information for a feature of a language, as returned by
 * `DeepLClient.getLanguagesForResource()`.
 */
export interface LanguageFeature {
  /** Availability status of this feature for this language, e.g. 'stable' or 'beta'. */
  readonly status: string;
}

/**
 * A language supported by a DeepL API resource, as returned by
 * `DeepLClient.getLanguagesForResource()`.
 */
export interface LanguageSupport {
  /** Language code (BCP 47), e.g. 'de' or 'en-US'. */
  readonly code: string;
  /** Name of the language in English. */
  readonly name: string;
  /** Availability status of this language, e.g. 'stable' or 'beta'. */
  readonly status: string;
  /** True if this language can be used as a source language with the queried resource. */
  readonly usableAsSource: boolean;
  /** True if this language can be used as a target language with the queried resource. */
  readonly usableAsTarget: boolean;
  /** Features supported for this language with the queried resource, keyed by feature name. */
  readonly features: Record<string, LanguageFeature>;
}
