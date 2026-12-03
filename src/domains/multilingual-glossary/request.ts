import { ArgumentError } from '../../core/errors.ts';
import { extractGlossaryId, type GlossaryRef } from '../../shared/ids.ts';
import { checkLanguageCode } from '../../shared/language.ts';
import type { MultilingualGlossaryDictionaryEntries } from './types.ts';

/** The encoded path of a glossary; throws ArgumentError if the glossary or its ID is missing. */
export function glossaryPath(glossary: GlossaryRef | null | undefined, message: string): string {
  const glossaryId = glossary ? extractGlossaryId(glossary) : undefined;
  if (!glossaryId) throw new ArgumentError(message);
  return `/v3/glossaries/${encodeURIComponent(glossaryId)}`;
}

/** Throws ArgumentError for an empty required string parameter. */
export function requireNonEmpty(value: string | undefined, name: string): void {
  if (!value) throw new ArgumentError(`Parameter "${name}" must not be empty`);
}

/** Converts glossary dictionaries to the `dictionaries` array of a v3 glossary request body. */
export function dictionariesToJson(
  dictionaries: MultilingualGlossaryDictionaryEntries[],
): Record<string, string>[] {
  for (const dict of dictionaries) {
    if (!dict?.entries || Object.keys(dict.entries.entries()).length === 0) {
      throw new ArgumentError('glossary dictionary entries must not be empty');
    }
    checkLanguageCode(dict.sourceLangCode, 'sourceLangCode');
    checkLanguageCode(dict.targetLangCode, 'targetLangCode');
  }
  return dictionaries.map((dict) => ({
    source_lang: dict.sourceLangCode,
    target_lang: dict.targetLangCode,
    entries: dict.entries.toTsv(),
    entries_format: 'tsv',
  }));
}

/** A dictionary with CSV entries, as an entry of the `dictionaries` array of a request body. */
export function csvDictionaryToJson(
  sourceLanguageCode: string,
  targetLanguageCode: string,
  csvContent: string,
): Record<string, string> {
  requireNonEmpty(sourceLanguageCode, 'sourceLanguageCode');
  requireNonEmpty(targetLanguageCode, 'targetLanguageCode');
  requireNonEmpty(csvContent, 'csvContent');
  return {
    source_lang: sourceLanguageCode,
    target_lang: targetLanguageCode,
    entries: csvContent,
    entries_format: 'csv',
  };
}
