// Information about the API resources that options of other domains refer to: glossaries,
// style rule lists, style profiles and translation memories. They live here, not in their
// domains, so that domains can accept them without depending on each other. Each domain
// re-exports its own.

import type { GlossaryId, StyleId, TranslationMemoryId } from './ids.ts';
import type { SourceGlossaryLanguageCode, TargetGlossaryLanguageCode } from './language-codes.ts';

/**
 * Information about a glossary, excluding the entry list. {@link GlossaryInfo} is compatible with
 * the /v2 glossary endpoints and can only support mono-lingual glossaries (e.g. a glossary with
 * only one source and target language defined).
 */
export interface GlossaryInfo {
  /** Unique ID assigned to the glossary. */
  readonly glossaryId: GlossaryId;
  /** User-defined name assigned to the glossary. */
  readonly name: string;
  /** Indicates whether the glossary may be used for translations. */
  readonly ready: boolean;
  /** Language code of the glossary source terms. */
  readonly sourceLang: SourceGlossaryLanguageCode;
  /** Language code of the glossary target terms. */
  readonly targetLang: TargetGlossaryLanguageCode;
  /** Time when the glossary was created. */
  readonly creationTime: Date;
  /** The number of entries contained in the glossary. */
  readonly entryCount: number;
}

/**
 * Information about a glossary dictionary, excluding the entry list. Is compatible with
 * the /v3 glossary endpoints and supports multi-lingual glossaries compared to the v2 version.
 * Glossaries now have multiple glossary dictionaries each with their own source language, target
 * language and entries.
 */
export interface MultilingualGlossaryDictionaryInfo {
  /** Language code of the glossary dictionary source terms. */
  readonly sourceLangCode: string;
  /** Language code of the glossary dictionary target terms. */
  readonly targetLangCode: string;
  /** The number of entries contained in the glossary dictionary. */
  readonly entryCount: number;
}

/** Information about a multilingual glossary, excluding the entry list. */
export interface MultilingualGlossaryInfo {
  /** ID of the associated glossary. */
  readonly glossaryId: string;
  /** Name of the glossary chosen during creation. */
  readonly name: string;
  /** The dictionaries of the glossary. */
  readonly dictionaries: MultilingualGlossaryDictionaryInfo[];
  /** Time when the glossary was created. */
  readonly creationTime: Date;
}

/** Custom instruction for a style rule. */
export interface CustomInstruction {
  /** Unique ID of the custom instruction. */
  readonly id: string;
  /** Label for the custom instruction. */
  readonly label: string;
  /** Prompt text for the custom instruction. */
  readonly prompt: string;
  /** Optional source language code for the custom instruction. */
  readonly sourceLanguage?: string;
}

/** Information about a style rule list. */
export interface StyleRuleInfo {
  /** Unique ID assigned to the style rule list. */
  readonly styleId: StyleId;
  /** User-defined name assigned to the style rule list. */
  readonly name: string;
  /** Time when the style rule list was created. */
  readonly creationTime: Date;
  /** Time when the style rule list was last updated. */
  readonly updatedTime: Date;
  /** Language code for the style rule list. */
  readonly language: string;
  /** Version number of the style rule list. */
  readonly version: number;
  /**
   * The predefined rules that have been enabled, as returned by the API: a map from category
   * (e.g. `dates_and_times`) to a map from rule to its setting, both with the API's
   * snake_case names.
   */
  readonly configuredRules?: Record<string, Record<string, string>>;
  /** Optional list of custom instructions. */
  readonly customInstructions?: CustomInstruction[];
}

/**
 * Information about a style profile: a named set of linked glossaries, style rule lists and
 * translation memories.
 */
export interface StyleProfile {
  /** Unique ID assigned to the style profile. */
  readonly styleProfileId: string;
  /** User-defined name of the style profile. */
  readonly name: string;
  /** Free-text description; undefined if the style profile has none. */
  readonly description?: string;
  /** The industry the style profile is written for; undefined if the style profile has none. */
  readonly industry?: string;
  /** IDs of the linked glossaries, highest priority first. */
  readonly glossaryIds: string[];
  /** IDs of the linked style rule lists. */
  readonly styleRuleIds: string[];
  /** IDs of the linked translation memories. */
  readonly translationMemoryIds: string[];
  /** Whether the order of glossaryIds sets the priority of the glossaries. */
  readonly glossaryPriorityOrderEnabled: boolean;
  /** Time when the style profile was created. */
  readonly creationTime: Date;
  /** Time when the style profile was last updated. */
  readonly updatedTime: Date;
}

/** Information about a translation memory. */
export interface TranslationMemoryInfo {
  readonly translationMemoryId: TranslationMemoryId;
  readonly name: string;
  readonly sourceLanguage: string;
  readonly targetLanguages: string[];
  readonly segmentCount: number;
  /** Undefined if the API did not provide the timestamp. */
  readonly creationTime?: Date;
  /** Undefined if the API did not provide the timestamp. */
  readonly updatedTime?: Date;
}
