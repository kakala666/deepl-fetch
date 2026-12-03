import { DeepLError } from '../../core/errors.ts';
import { standardizeLanguageCode } from '../../shared/language.ts';
import type { SourceLanguageCode } from '../../shared/language-codes.ts';
import type { WriteResult } from './types.ts';

interface WriteResultApiResponse {
  text: string;
  detected_source_language: string;
  target_language: string;
}

export function parseWriteResults(body: unknown): WriteResult[] {
  return (body as { improvements: WriteResultApiResponse[] }).improvements.map((improvement) => ({
    text: improvement.text,
    detectedSourceLang: standardizeLanguageCode(
      improvement.detected_source_language,
    ) as SourceLanguageCode,
    targetLang: improvement.target_language,
  }));
}

/** Throws a DeepLError unless the response holds one improvement per text sent. */
export function checkResultCount(results: WriteResult[], expectedCount: number): void {
  if (results.length !== expectedCount) {
    throw new DeepLError(
      `Expected ${expectedCount} improvements in the response, received ${results.length}`,
    );
  }
}
