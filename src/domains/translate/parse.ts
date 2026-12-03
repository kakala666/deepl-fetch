import { standardizeLanguageCode } from '../../shared/language.ts';
import type { SourceLanguageCode } from '../../shared/language-codes.ts';
import type { TextResult } from './types.ts';

interface TextResultApiResponse {
  text: string;
  detected_source_language: string;
  billed_characters: number;
  model_type_used?: string;
  tag_handling_version?: unknown;
}

export function parseTextResults(body: unknown): TextResult[] {
  return (body as { translations: TextResultApiResponse[] }).translations.map((translation) => ({
    text: translation.text,
    detectedSourceLang: standardizeLanguageCode(
      translation.detected_source_language,
    ) as SourceLanguageCode,
    billedCharacters: translation.billed_characters,
    modelTypeUsed: translation.model_type_used,
    tagHandlingVersion:
      typeof translation.tag_handling_version === 'string'
        ? translation.tag_handling_version
        : undefined,
  }));
}
