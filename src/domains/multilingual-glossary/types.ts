import type { BaseRequestOptions } from '../../core/request-options.ts';
import type { GlossaryEntries } from '../../shared/glossary-entries.ts';

export type {
  MultilingualGlossaryDictionaryInfo,
  MultilingualGlossaryInfo,
} from '../../shared/resources.ts';

/** Information about a glossary dictionary, including the entry list. */
export interface MultilingualGlossaryDictionaryEntries {
  /** Language code of the glossary dictionary source terms. */
  readonly sourceLangCode: string;
  /** Language code of the glossary dictionary target terms. */
  readonly targetLangCode: string;
  /** The entries in the glossary dictionary. */
  readonly entries: GlossaryEntries;
}

/**
 * Options for {@link DeepLClient.createMultilingualGlossary} and
 * {@link DeepLClient.createMultilingualGlossaryFromCsv}.
 */
export type CreateMultilingualGlossaryOptions = BaseRequestOptions;

/**
 * Options for {@link DeepLClient.replaceMultilingualGlossaryDictionary} and
 * {@link DeepLClient.replaceMultilingualGlossaryDictionaryFromCsv}.
 */
export type ReplaceMultilingualGlossaryDictionaryOptions = BaseRequestOptions;

/**
 * Options for {@link DeepLClient.updateMultilingualGlossary}. Only the fields that are set are
 * sent.
 */
export interface UpdateMultilingualGlossaryOptions extends BaseRequestOptions {
  /** New name of the glossary. */
  name?: string;
  /**
   * Dictionaries to merge into the glossary: the entries of each are merged into the existing
   * dictionary of the same language pair, which is created if it does not exist.
   */
  dictionaries?: MultilingualGlossaryDictionaryEntries[];
}
