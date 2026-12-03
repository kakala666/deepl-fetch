import { ArgumentError } from '../core/errors.ts';

export type GlossaryId = string;
export type StyleId = string;
export type TranslationMemoryId = string;

// References to resources of other domains, as the shapes this library reads from them: an ID
// string, or any object carrying the ID, such as a GlossaryInfo. Domains use these instead of
// each other's types, so they stay independent; the full info types are assignable to them.

/** A glossary: its ID, or a GlossaryInfo or MultilingualGlossaryInfo. */
export type GlossaryRef = GlossaryId | { readonly glossaryId: GlossaryId };
/** A style rule list: its ID, or a StyleRuleInfo. */
export type StyleRuleRef = StyleId | { readonly styleId: StyleId };
/** A style profile: its ID, or a StyleProfile. */
export type StyleProfileRef = string | { readonly styleProfileId: string };
/** A translation memory: its ID, or a TranslationMemoryInfo. */
export type TranslationMemoryRef = TranslationMemoryId | { readonly translationMemoryId: string };

/** The ID of a glossary given as an ID or an object carrying it. */
export function extractGlossaryId(glossary: GlossaryRef): GlossaryId {
  return typeof glossary === 'string' ? glossary : glossary.glossaryId;
}

/** The ID of a style profile; throws ArgumentError if it is empty or missing. */
export function extractStyleProfileId(styleProfile: StyleProfileRef): string {
  const id = typeof styleProfile === 'string' ? styleProfile : styleProfile?.styleProfileId;
  if (!id) {
    throw new ArgumentError('Parameter "styleProfile" must not be empty');
  }
  return id;
}

/** The ID of a translation memory; throws ArgumentError if it is empty or missing. */
export function extractTranslationMemoryId(translationMemory: TranslationMemoryRef): string {
  const id =
    typeof translationMemory === 'string'
      ? translationMemory
      : translationMemory?.translationMemoryId;
  if (!id) {
    throw new ArgumentError(
      'translationMemory should be a TranslationMemoryId (string) or a TranslationMemoryInfo object.',
    );
  }
  return id;
}
