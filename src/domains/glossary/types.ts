import type { GlossaryId } from '../../shared/ids.ts';
import type {
  SourceGlossaryLanguageCode,
  TargetGlossaryLanguageCode,
} from '../../shared/language-codes.ts';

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
