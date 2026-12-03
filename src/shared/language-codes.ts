// Language code types, ported verbatim from deepl-node's types.ts.

/**
 * Language codes that may be used as a source or target language.
 * Note: although the language code type definitions are case-sensitive, this package and the DeepL
 * API accept case-insensitive language codes.
 */
export type CommonLanguageCode =
  | 'ace'
  | 'af'
  | 'an'
  | 'ar'
  | 'as'
  | 'ay'
  | 'az'
  | 'ba'
  | 'be'
  | 'bg'
  | 'bho'
  | 'bn'
  | 'br'
  | 'bs'
  | 'ca'
  | 'ceb'
  | 'ckb'
  | 'cs'
  | 'cy'
  | 'da'
  | 'de'
  | 'el'
  | 'eo'
  | 'es'
  | 'et'
  | 'eu'
  | 'fa'
  | 'fi'
  | 'fr'
  | 'ga'
  | 'gl'
  | 'gn'
  | 'gom'
  | 'gu'
  | 'ha'
  | 'he'
  | 'hi'
  | 'hr'
  | 'ht'
  | 'hu'
  | 'hy'
  | 'id'
  | 'ig'
  | 'is'
  | 'it'
  | 'ja'
  | 'jv'
  | 'ka'
  | 'kk'
  | 'kmr'
  | 'ko'
  | 'ky'
  | 'la'
  | 'lb'
  | 'lmo'
  | 'ln'
  | 'lt'
  | 'lv'
  | 'mai'
  | 'mg'
  | 'mi'
  | 'mk'
  | 'ml'
  | 'mn'
  | 'mr'
  | 'ms'
  | 'mt'
  | 'my'
  | 'nb'
  | 'ne'
  | 'nl'
  | 'oc'
  | 'om'
  | 'pa'
  | 'pag'
  | 'pam'
  | 'pl'
  | 'prs'
  | 'ps'
  | 'qu'
  | 'ro'
  | 'ru'
  | 'sa'
  | 'scn'
  | 'sk'
  | 'sl'
  | 'sq'
  | 'sr'
  | 'st'
  | 'su'
  | 'sv'
  | 'sw'
  | 'ta'
  | 'te'
  | 'tg'
  | 'th'
  | 'tk'
  | 'tl'
  | 'tn'
  | 'tr'
  | 'ts'
  | 'tt'
  | 'uk'
  | 'ur'
  | 'uz'
  | 'vi'
  | 'wo'
  | 'xh'
  | 'yi'
  | 'yue'
  | 'zh'
  | 'zu';

/**
 * Language codes that may be used as a source language.
 * Note: although the language code type definitions are case-sensitive, this package and the DeepL
 * API accept case-insensitive language codes.
 */
export type SourceLanguageCode = CommonLanguageCode | 'en' | 'pt';

/**
 * Language codes that may be used as a target language.
 * 'en' and 'pt' translate as American English (en-US) and European Portuguese (pt-PT); use a
 * regional variant to choose explicitly.
 * Note: although the language code type definitions are case-sensitive, this package and the DeepL
 * API accept case-insensitive language codes.
 */
export type TargetLanguageCode =
  | CommonLanguageCode
  | 'en'
  | 'pt'
  | 'de-CH'
  | 'de-DE'
  | 'en-GB'
  | 'en-US'
  | 'es-419'
  | 'es-ES'
  | 'fr-CA'
  | 'fr-FR'
  | 'pt-BR'
  | 'pt-PT'
  | 'zh-HANS'
  | 'zh-HANT';

/**
 * All language codes, including source-only and target-only language codes.
 * Note: although the language code type definitions are case-sensitive, this package and the DeepL
 * API accept case-insensitive language codes.
 */
export type LanguageCode = SourceLanguageCode | TargetLanguageCode;

/**
 * Accepted for source-language parameters: any {@link SourceLanguageCode}, or any other language
 * code string (e.g. one returned by getSourceLanguages() that this package does not list yet).
 */
export type SourceLanguageCodeInput = SourceLanguageCode | (string & Record<never, never>);

/**
 * Accepted for target-language parameters: any {@link TargetLanguageCode}, or any other language
 * code string (e.g. one returned by getTargetLanguages() that this package does not list yet).
 */
export type TargetLanguageCodeInput = TargetLanguageCode | (string & Record<never, never>);

/**
 * Accepted for language parameters that take source or target languages: any
 * {@link LanguageCode}, or any other language code string.
 */
export type LanguageCodeInput = LanguageCode | (string & Record<never, never>);

/**
 * Language codes that do not include a regional variant, for example 'en' is included, but 'en-US'
 * is not.
 */
export type NonRegionalLanguageCode = CommonLanguageCode | 'en' | 'pt';

/**
 * Language codes that may be used as a source language for glossaries.
 * Note: although the language code type definitions are case-sensitive, this package and the DeepL
 * API accept case-insensitive language codes.
 */
export type SourceGlossaryLanguageCode =
  | 'ar'
  | 'bg'
  | 'cs'
  | 'da'
  | 'de'
  | 'el'
  | 'en'
  | 'es'
  | 'et'
  | 'fi'
  | 'fr'
  | 'he'
  | 'hu'
  | 'id'
  | 'it'
  | 'ja'
  | 'ko'
  | 'lt'
  | 'lv'
  | 'nb'
  | 'nl'
  | 'pl'
  | 'pt'
  | 'ro'
  | 'ru'
  | 'sk'
  | 'sl'
  | 'sv'
  | 'tr'
  | 'uk'
  | 'vi'
  | 'zh';

/**
 * Language codes that may be used as a target language for glossaries.
 * Note: although the language code type definitions are case-sensitive, this package and the DeepL
 * API accept case-insensitive language codes.
 */
export type TargetGlossaryLanguageCode = SourceGlossaryLanguageCode;
