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
