// Request body fields shared by text and document translation.

import { ArgumentError } from '../core/errors.ts';
import type { GlossaryRef, StyleProfileRef, StyleRuleRef, TranslationMemoryRef } from './ids.ts';
import { standardizeLanguageCode } from './language.ts';
import type { LanguageCodeInput } from './language-codes.ts';

// `string & Record<never, never>` accepts any string, e.g. values the API adds later, while
// keeping editor completion for the listed members.
export type Formality =
  | 'less'
  | 'more'
  | 'default'
  | 'prefer_less'
  | 'prefer_more'
  | (string & Record<never, never>);
/**
 * Sentence splitting mode: '1' (split on punctuation and newlines), '0' (no splitting) or
 * 'nonewlines' (split on punctuation only). 'off' is sent as '0'.
 */
export type SentenceSplittingMode =
  | '1'
  | '0'
  | 'off'
  | 'nonewlines'
  | (string & Record<never, never>);
export type TagHandlingMode = 'html' | 'xml' | (string & Record<never, never>);
export type TagHandlingVersion = 'v1' | 'v2' | (string & Record<never, never>);
export type ModelType =
  | 'quality_optimized'
  | 'latency_optimized'
  | 'prefer_quality_optimized'
  | (string & Record<never, never>);
export type TagList = string | string[];

/** The style-rule, style-profile and translation-memory options of a translation. */
export interface StyleAndTranslationMemoryOptions {
  styleRule?: StyleRuleRef;
  styleProfile?: StyleProfileRef;
  translationMemory?: TranslationMemoryRef;
  translationMemoryThreshold?: number;
}

function glossaryIdOf(glossary: GlossaryRef | null | undefined, message: string): string {
  if (typeof glossary === 'string') return glossary;
  if (glossary?.glossaryId === undefined) throw new ArgumentError(message);
  return glossary.glossaryId;
}

/**
 * Validates and prepares the body fields common to text and document translation: languages,
 * formality and glossaries. `glossary_ids` is an array; a form body joins it with commas.
 */
export function buildTranslationBody(
  sourceLang: LanguageCodeInput | null | undefined,
  targetLang: LanguageCodeInput,
  formality: Formality | undefined,
  glossary: GlossaryRef | null | undefined,
  glossaryIds: (GlossaryRef | null)[] | null | undefined,
): Record<string, unknown> {
  const body: Record<string, unknown> = { target_lang: standardizeLanguageCode(targetLang) };
  if (sourceLang !== null && sourceLang !== undefined) {
    body.source_lang = standardizeLanguageCode(sourceLang);
  }

  // A null option is unset, like undefined. An empty glossaryIds array means no glossaries, so
  // no empty glossary_ids field is sent.
  const hasGlossary = glossary !== undefined && glossary !== null;
  const hasGlossaryIds =
    glossaryIds !== undefined && glossaryIds !== null && glossaryIds.length > 0;
  if (hasGlossary && hasGlossaryIds) {
    throw new ArgumentError(
      'glossary and glossaryIds options cannot be used together, please use only one.',
    );
  }
  if (hasGlossaryIds && glossaryIds.length > 5) {
    throw new ArgumentError('glossaryIds option supports at most 5 glossaries.');
  }

  if (formality !== undefined) {
    body.formality = String(formality).toLowerCase();
  }
  if (hasGlossary) {
    body.glossary_id = glossaryIdOf(
      glossary,
      'glossary option should be a string containing the Glossary ID or a GlossaryInfo object.',
    );
  }
  if (hasGlossaryIds) {
    body.glossary_ids = glossaryIds.map((id) =>
      glossaryIdOf(
        id,
        'glossaryIds entries should be strings containing the Glossary ID or GlossaryInfo objects.',
      ),
    );
  }
  return body;
}

/** Validates and sets the style-rule, style-profile and translation-memory body fields. */
export function setStyleAndTranslationMemoryOptions(
  body: Record<string, unknown>,
  options: StyleAndTranslationMemoryOptions,
): void {
  // A null option is unset, like undefined.
  const { styleRule, styleProfile, translationMemory, translationMemoryThreshold } = options;
  if (styleRule !== undefined && styleRule !== null) {
    if (typeof styleRule !== 'string' && styleRule.styleId === undefined) {
      throw new ArgumentError(
        'styleRule option should be a StyleId (string) containing the Style Rule ID or a StyleRuleInfo object.',
      );
    }
    body.style_id = typeof styleRule === 'string' ? styleRule : styleRule.styleId;
  }
  if (styleProfile !== undefined && styleProfile !== null) {
    if (typeof styleProfile !== 'string' && styleProfile.styleProfileId === undefined) {
      throw new ArgumentError(
        'styleProfile option should be a string containing the style profile ID or a StyleProfile object.',
      );
    }
    body.style_profile_id =
      typeof styleProfile === 'string' ? styleProfile : styleProfile.styleProfileId;
  }
  if (translationMemory !== undefined && translationMemory !== null) {
    if (
      typeof translationMemory !== 'string' &&
      translationMemory.translationMemoryId === undefined
    ) {
      throw new ArgumentError(
        'translationMemory option should be a TranslationMemoryId (string) or a TranslationMemoryInfo object.',
      );
    }
    body.translation_memory_id =
      typeof translationMemory === 'string'
        ? translationMemory
        : translationMemory.translationMemoryId;
  }
  if (translationMemoryThreshold !== undefined) {
    if (translationMemory === undefined || translationMemory === null) {
      throw new ArgumentError('translationMemoryThreshold requires translationMemory');
    }
    if (translationMemoryThreshold < 0 || translationMemoryThreshold > 100) {
      throw new ArgumentError('translationMemoryThreshold must be a number between 0 and 100.');
    }
    body.translation_memory_threshold = translationMemoryThreshold;
  }
}
