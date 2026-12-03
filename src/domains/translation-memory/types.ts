import type { TranslationMemoryId } from '../../shared/ids.ts';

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
