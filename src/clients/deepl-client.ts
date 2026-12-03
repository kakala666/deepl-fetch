import type { BinaryInput } from '../core/binary.ts';
import { clockFrom } from '../core/clock.ts';
import { ArgumentError } from '../core/errors.ts';
import { HttpClient } from '../core/http-client.ts';
import { silentLogger } from '../core/logger.ts';
import {
  buildRequestHeaders,
  DEFAULT_MIN_TIMEOUT,
  type DeepLClientOptions,
  resolveMaxRetries,
  resolveServerUrl,
} from '../core/options.ts';
import type { BaseRequestOptions, RequestOptions, WaitOptions } from '../core/request-options.ts';
import * as documents from '../domains/document/operations.ts';
import type {
  DocumentHandle,
  DocumentStatus,
  DocumentTranslateOptions,
} from '../domains/document/types.ts';
import * as glossary from '../domains/glossary/operations.ts';
import type { GlossaryInfo } from '../domains/glossary/types.ts';
import * as languages from '../domains/languages/operations.ts';
import type {
  GetLanguagesForResourceOptions,
  GlossaryLanguagePair,
  Language,
  LanguageResource,
  LanguageResourceName,
  LanguageSupport,
} from '../domains/languages/types.ts';
import * as mlGlossary from '../domains/multilingual-glossary/operations.ts';
import type {
  CreateMultilingualGlossaryOptions,
  MultilingualGlossaryDictionaryEntries,
  MultilingualGlossaryDictionaryInfo,
  MultilingualGlossaryInfo,
  ReplaceMultilingualGlossaryDictionaryOptions,
  UpdateMultilingualGlossaryOptions,
} from '../domains/multilingual-glossary/types.ts';
import * as spokenTerms from '../domains/spoken-terms/operations.ts';
import type {
  CreateSpokenTermsOptions,
  ReplaceSpokenTermsListOptions,
  SpokenTerms,
  SpokenTermsEntries,
  SpokenTermsList,
  UpdateSpokenTermsOptions,
} from '../domains/spoken-terms/types.ts';
import * as styleProfiles from '../domains/style-profiles/operations.ts';
import type {
  CreateStyleProfileOptions,
  StyleProfile,
  UpdateStyleProfileOptions,
} from '../domains/style-profiles/types.ts';
import * as styleRules from '../domains/style-rules/operations.ts';
import type {
  CreateStyleRuleCustomInstructionOptions,
  CreateStyleRuleOptions,
  CustomInstruction,
  CustomInstructionRequestBody,
  StyleRuleInfo,
  UpdateStyleRuleConfiguredRulesOptions,
  UpdateStyleRuleCustomInstructionOptions,
  UpdateStyleRuleNameOptions,
} from '../domains/style-rules/types.ts';
import * as translate from '../domains/translate/operations.ts';
import type { TextResult, TranslateTextOptions } from '../domains/translate/types.ts';
import * as tm from '../domains/translation-memory/operations.ts';
import type {
  CreateTranslationMemoryImportOptions,
  ImportTranslationMemoryOptions,
  TranslationMemoryExport,
  TranslationMemoryImport,
  TranslationMemoryInfo,
  TranslationMemoryJob,
  TranslationMemorySegments,
  TranslationMemorySegmentsOptions,
} from '../domains/translation-memory/types.ts';
import * as usage from '../domains/usage/operations.ts';
import type { Usage } from '../domains/usage/types.ts';
import * as write from '../domains/write/operations.ts';
import type {
  CorrectTextOptions,
  RephraseTextOptions,
  WriteResult,
} from '../domains/write/types.ts';
import type { GlossaryEntries } from '../shared/glossary-entries.ts';
import type { GlossaryId, StyleId, TranslationMemoryId } from '../shared/ids.ts';
import type {
  LanguageCodeInput,
  SourceLanguageCodeInput,
  TargetLanguageCodeInput,
} from '../shared/language-codes.ts';

export class DeepLClient {
  private readonly http: HttpClient;
  /**
   * Client for the pre-signed storage URLs of translation memory files. Built from scratch
   * rather than from the API headers: a client that never holds the auth key or the custom
   * headers cannot leak them to the storage. Only the User-Agent is carried over.
   */
  private readonly storage: HttpClient;

  constructor(authKey: string, options: DeepLClientOptions = {}) {
    const key = authKey.trim();
    if (key === '') {
      throw new ArgumentError('authKey must be a non-empty string');
    }
    const headers = buildRequestHeaders(key, options);
    const config = {
      serverUrl: resolveServerUrl(key, options.serverUrl),
      maxRetries: resolveMaxRetries(options.maxRetries),
      minTimeout: options.minTimeout ?? DEFAULT_MIN_TIMEOUT,
      fetch: options.fetch ?? globalThis.fetch,
      clock: clockFrom(options),
      logger: options.logger ?? silentLogger,
    };
    this.http = new HttpClient({ ...config, headers });
    this.storage = new HttpClient({
      ...config,
      headers: new Headers({ 'User-Agent': headers.get('user-agent') ?? '' }),
    });
  }

  private get tmClients(): tm.TranslationMemoryClients {
    return { api: this.http, storage: this.storage };
  }

  /**
   * Queries usage during the current billing period: character usage, and for API Pro accounts
   * also this key's character usage, speech minutes, per-product usage and the period's dates.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return Fulfills with Usage object on success.
   */
  getUsage(options?: RequestOptions): Promise<Usage> {
    return usage.getUsage(this.http, options);
  }

  /**
   * Queries source languages supported by DeepL API.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return Fulfills with array of Language objects containing available source languages.
   */
  getSourceLanguages(options?: RequestOptions): Promise<readonly Language[]> {
    return languages.getSourceLanguages(this.http, options);
  }

  /**
   * Queries target languages supported by DeepL API.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return Fulfills with array of Language objects containing available target languages.
   */
  getTargetLanguages(options?: RequestOptions): Promise<readonly Language[]> {
    return languages.getTargetLanguages(this.http, options);
  }

  /**
   * Queries language pairs supported for glossaries by DeepL API.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return Fulfills with an array of GlossaryLanguagePair objects containing languages supported
   *     for glossaries.
   */
  getGlossaryLanguagePairs(options?: RequestOptions): Promise<readonly GlossaryLanguagePair[]> {
    return languages.getGlossaryLanguagePairs(this.http, options);
  }

  /**
   * Retrieves the languages supported by a DeepL API resource, along with each language's
   * status and the features it supports with that resource.
   * @param resource The resource to query languages for, e.g. 'translate_text' or 'glossary'.
   * @param options Optional settings; `include` adds beta languages and features, or features
   *     relying on third-party providers.
   * @returns An array of objects, one per supported language.
   * @throws {ArgumentError} If the resource is empty.
   */
  getLanguagesForResource(
    resource: LanguageResourceName,
    options?: GetLanguagesForResourceOptions,
  ): Promise<LanguageSupport[]> {
    return languages.getLanguagesForResource(this.http, resource, options);
  }

  /**
   * Retrieves the resources supported by the DeepL API, along with their features and whether
   * each feature requires support from the source and/or target language.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @returns An array of objects, one per supported resource.
   */
  getLanguageResources(options?: RequestOptions): Promise<LanguageResource[]> {
    return languages.getLanguageResources(this.http, options);
  }

  /**
   * Translates specified text string or array of text strings into the target language.
   * @param texts Text string or array of strings containing input text(s) to translate.
   * @param sourceLang Language code of input text language, or null (or undefined) to use
   *     auto-detection.
   * @param targetLang Language code of language to translate into.
   * @param options Optional TranslateTextOptions object containing additional options
   *     controlling translation.
   * @return Fulfills with a TextResult object or an array of TextResult objects corresponding to
   *     input texts; use the `TextResult.text` property to access the translated text.
   */
  translateText<T extends string | string[]>(
    texts: T,
    sourceLang: SourceLanguageCodeInput | null,
    targetLang: TargetLanguageCodeInput,
    options?: TranslateTextOptions,
  ): Promise<T extends string ? TextResult : TextResult[]> {
    return translate.translateText(this.http, texts, sourceLang, targetLang, options);
  }

  /**
   * Rephrases the given text(s), optionally in a writing style or tone.
   * @param texts Text to rephrase, or an array of texts.
   * @param targetLang Target language code, or `null` to keep the language of the input text.
   * @param options Rephrasing options, see {@link RephraseTextOptions}.
   * @return Promise of a {@link WriteResult}, or an array of them if `texts` is an array.
   * @throws {ArgumentError} If targetLang is an empty string.
   * @throws {DeepLError} If any error occurs while communicating with the DeepL API.
   */
  rephraseText<T extends string | string[]>(
    texts: T,
    targetLang?: string | null,
    options?: RephraseTextOptions,
  ): Promise<T extends string ? WriteResult : WriteResult[]> {
    return write.rephraseText(this.http, texts, targetLang, options);
  }

  /**
   * Corrects grammar, spelling and punctuation of the given text(s).
   * @param texts Text to correct, or an array of texts.
   * @param targetLang Target language code, or `null` to keep the language of the input text.
   * @param options Additional options, see {@link CorrectTextOptions}.
   * @return Promise of a {@link WriteResult}, or an array of them if `texts` is an array.
   * @throws {ArgumentError} If targetLang is an empty string.
   * @throws {DeepLError} If any error occurs while communicating with the DeepL API.
   */
  correctText<T extends string | string[]>(
    texts: T,
    targetLang?: string | null,
    options?: CorrectTextOptions,
  ): Promise<T extends string ? WriteResult : WriteResult[]> {
    return write.correctText(this.http, texts, targetLang, options);
  }

  /**
   * Creates a new glossary on the DeepL server with given name, languages, and entries.
   * The create request is retried only when it was not sent, so a retry never duplicates it.
   * @param name User-defined name to assign to the glossary.
   * @param sourceLang Language code of the glossary source terms.
   * @param targetLang Language code of the glossary target terms.
   * @param entries The source- & target-term pairs to add to the glossary.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return Fulfills with a GlossaryInfo containing details about the created glossary.
   */
  createGlossary(
    name: string,
    sourceLang: LanguageCodeInput,
    targetLang: LanguageCodeInput,
    entries: GlossaryEntries,
    options?: RequestOptions,
  ): Promise<GlossaryInfo> {
    return glossary.createGlossary(this.http, name, sourceLang, targetLang, entries, options);
  }

  /**
   * Creates a new glossary on DeepL server with given name, languages, and CSV data.
   * The create request is retried only when it was not sent, so a retry never duplicates it.
   * @param name User-defined name to assign to the glossary.
   * @param sourceLang Language code of the glossary source terms.
   * @param targetLang Language code of the glossary target terms.
   * @param csvContent The CSV content: bytes, a Blob or a stream. To read a CSV file by path,
   *     use `createGlossaryWithCsv` of `deepl-fetch/fs`.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return Fulfills with a GlossaryInfo containing details about the created glossary.
   */
  createGlossaryWithCsv(
    name: string,
    sourceLang: LanguageCodeInput,
    targetLang: LanguageCodeInput,
    csvContent: BinaryInput,
    options?: RequestOptions,
  ): Promise<GlossaryInfo> {
    return glossary.createGlossaryWithCsv(
      this.http,
      name,
      sourceLang,
      targetLang,
      csvContent,
      options,
    );
  }

  /**
   * Retrieves information about the glossary with the specified ID.
   * This does not retrieve the glossary entries.
   * @param glossaryId ID of glossary to retrieve.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return Fulfills with GlossaryInfo containing details about the glossary.
   */
  getGlossary(glossaryId: GlossaryId, options?: RequestOptions): Promise<GlossaryInfo> {
    return glossary.getGlossary(this.http, glossaryId, options);
  }

  /**
   * Retrieves information about all available glossaries.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return Fulfills with array of GlossaryInfo containing details about all available glossaries.
   */
  listGlossaries(options?: RequestOptions): Promise<GlossaryInfo[]> {
    return glossary.listGlossaries(this.http, options);
  }

  /**
   * Retrieves the entries stored with the glossary with the given glossary ID or GlossaryInfo.
   * @param glossary Glossary ID or GlossaryInfo of glossary to retrieve entries of.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return Fulfills with GlossaryEntries holding the glossary entries.
   */
  getGlossaryEntries(
    glossaryToQuery: GlossaryId | GlossaryInfo,
    options?: RequestOptions,
  ): Promise<GlossaryEntries> {
    return glossary.getGlossaryEntries(this.http, glossaryToQuery, options);
  }

  /**
   * Deletes the glossary with the given glossary ID or GlossaryInfo.
   * @param glossary Glossary ID or GlossaryInfo of glossary to be deleted.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return Fulfills with undefined when the glossary is deleted.
   */
  deleteGlossary(
    glossaryToDelete: GlossaryId | GlossaryInfo,
    options?: RequestOptions,
  ): Promise<void> {
    return glossary.deleteGlossary(this.http, glossaryToDelete, options);
  }

  /**
   * Creates a glossary with given name with all of the specified dictionaries, each with their
   * own language pair and entries. The glossary may be used in the translateText functions.
   * Glossaries are not regional specific: a glossary with target language EN may be used to
   * translate texts into both EN-US and EN-GB. To create a glossary from CSV content, see
   * {@link createMultilingualGlossaryFromCsv}.
   * The create request is retried only when it was not sent, so a retry never duplicates it.
   * @param name User-defined name to attach to glossary.
   * @param glossaryDicts The dictionaries of the glossary.
   * @param options Additional options, see {@link CreateMultilingualGlossaryOptions}.
   * @return Object with details about the newly created glossary.
   * @throws {ArgumentError} If any argument is invalid.
   */
  createMultilingualGlossary(
    name: string,
    glossaryDicts: MultilingualGlossaryDictionaryEntries[],
    options?: CreateMultilingualGlossaryOptions,
  ): Promise<MultilingualGlossaryInfo> {
    return mlGlossary.createMultilingualGlossary(this.http, name, glossaryDicts, options);
  }

  /**
   * Creates a multilingual glossary with the given name with one dictionary given as CSV.
   * The create request is retried only when it was not sent, so a retry never duplicates it.
   * @param name User-defined name to attach to the glossary.
   * @param sourceLanguageCode Source language code of the dictionary.
   * @param targetLanguageCode Target language code of the dictionary.
   * @param csvContent CSV-formatted string containing the dictionary entries.
   * @param options Additional options, see {@link CreateMultilingualGlossaryOptions}.
   * @return Object with details about the newly created glossary.
   * @throws {ArgumentError} If any argument is invalid.
   */
  createMultilingualGlossaryFromCsv(
    name: string,
    sourceLanguageCode: string,
    targetLanguageCode: string,
    csvContent: string,
    options?: CreateMultilingualGlossaryOptions,
  ): Promise<MultilingualGlossaryInfo> {
    return mlGlossary.createMultilingualGlossaryFromCsv(
      this.http,
      name,
      sourceLanguageCode,
      targetLanguageCode,
      csvContent,
      options,
    );
  }

  /**
   * Retrieves information about the glossary with the specified ID. This does not retrieve the
   * glossary entries.
   * @param glossary The ID of the glossary to retrieve, or its MultilingualGlossaryInfo.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return Object with details about the specified glossary.
   * @throws {ArgumentError} If the glossary ID is empty.
   */
  getMultilingualGlossary(
    glossaryToGet: GlossaryId | MultilingualGlossaryInfo,
    options?: RequestOptions,
  ): Promise<MultilingualGlossaryInfo> {
    return mlGlossary.getMultilingualGlossary(this.http, glossaryToGet, options);
  }

  /**
   * Retrieves the dictionary entries of a glossary for the given language pair.
   * @param glossary The ID of the glossary, or its MultilingualGlossaryInfo.
   * @param sourceLanguageCode Source language code of the dictionary.
   * @param targetLanguageCode Target language code of the dictionary.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return The dictionary with its entries.
   * @throws {NotFoundError} If the glossary has no dictionary for the language pair.
   */
  getMultilingualGlossaryDictionaryEntries(
    glossaryToQuery: GlossaryId | MultilingualGlossaryInfo,
    sourceLanguageCode: string,
    targetLanguageCode: string,
    options?: RequestOptions,
  ): Promise<MultilingualGlossaryDictionaryEntries> {
    return mlGlossary.getMultilingualGlossaryDictionaryEntries(
      this.http,
      glossaryToQuery,
      sourceLanguageCode,
      targetLanguageCode,
      options,
    );
  }

  /**
   * Retrieves information about all available multilingual glossaries.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return Array of objects with details about each glossary.
   */
  listMultilingualGlossaries(options?: RequestOptions): Promise<MultilingualGlossaryInfo[]> {
    return mlGlossary.listMultilingualGlossaries(this.http, options);
  }

  /**
   * Deletes the glossary with the given ID or MultilingualGlossaryInfo.
   * @param glossary The ID of the glossary to delete, or its MultilingualGlossaryInfo.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @throws {ArgumentError} If the glossary ID is empty.
   */
  deleteMultilingualGlossary(
    glossaryToDelete: GlossaryId | MultilingualGlossaryInfo,
    options?: RequestOptions,
  ): Promise<void> {
    return mlGlossary.deleteMultilingualGlossary(this.http, glossaryToDelete, options);
  }

  /**
   * Deletes the dictionary of a glossary for the given language pair.
   * @param glossary The ID of the glossary, or its MultilingualGlossaryInfo.
   * @param sourceLanguageCode Source language code of the dictionary.
   * @param targetLanguageCode Target language code of the dictionary.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  deleteMultilingualGlossaryDictionary(
    glossaryToChange: GlossaryId | MultilingualGlossaryInfo,
    sourceLanguageCode: string,
    targetLanguageCode: string,
    options?: RequestOptions,
  ): Promise<void> {
    return mlGlossary.deleteMultilingualGlossaryDictionary(
      this.http,
      glossaryToChange,
      sourceLanguageCode,
      targetLanguageCode,
      options,
    );
  }

  /**
   * Replaces the dictionary of a glossary for the dictionary's language pair, creating it if
   * the glossary has none.
   * @param glossary The ID of the glossary, or its MultilingualGlossaryInfo.
   * @param glossaryDict The dictionary with the new entries.
   * @param options Additional options, see {@link ReplaceMultilingualGlossaryDictionaryOptions}.
   * @return Object with details about the replaced dictionary.
   */
  replaceMultilingualGlossaryDictionary(
    glossaryToChange: GlossaryId | MultilingualGlossaryInfo,
    glossaryDict: MultilingualGlossaryDictionaryEntries,
    options?: ReplaceMultilingualGlossaryDictionaryOptions,
  ): Promise<MultilingualGlossaryDictionaryInfo> {
    return mlGlossary.replaceMultilingualGlossaryDictionary(
      this.http,
      glossaryToChange,
      glossaryDict,
      options,
    );
  }

  /**
   * Replaces the dictionary of a glossary for the given language pair with CSV entries,
   * creating it if the glossary has none.
   * @param glossary The ID of the glossary, or its MultilingualGlossaryInfo.
   * @param sourceLanguageCode Source language code of the dictionary.
   * @param targetLanguageCode Target language code of the dictionary.
   * @param csvContent CSV-formatted string containing the dictionary entries.
   * @param options Additional options, see {@link ReplaceMultilingualGlossaryDictionaryOptions}.
   * @return Object with details about the replaced dictionary.
   */
  replaceMultilingualGlossaryDictionaryFromCsv(
    glossaryToChange: GlossaryId | MultilingualGlossaryInfo,
    sourceLanguageCode: string,
    targetLanguageCode: string,
    csvContent: string,
    options?: ReplaceMultilingualGlossaryDictionaryOptions,
  ): Promise<MultilingualGlossaryDictionaryInfo> {
    return mlGlossary.replaceMultilingualGlossaryDictionaryFromCsv(
      this.http,
      glossaryToChange,
      sourceLanguageCode,
      targetLanguageCode,
      csvContent,
      options,
    );
  }

  /**
   * Updates the name and merges dictionaries of a glossary; only the options that are set are
   * changed.
   * @param glossary The ID of the glossary, or its MultilingualGlossaryInfo.
   * @param options The changes, see {@link UpdateMultilingualGlossaryOptions}.
   * @return Object with details about the updated glossary.
   */
  updateMultilingualGlossary(
    glossaryToChange: GlossaryId | MultilingualGlossaryInfo,
    options?: UpdateMultilingualGlossaryOptions,
  ): Promise<MultilingualGlossaryInfo> {
    return mlGlossary.updateMultilingualGlossary(this.http, glossaryToChange, options);
  }

  /**
   * Renames a glossary.
   * @param glossary The ID of the glossary, or its MultilingualGlossaryInfo.
   * @param name The new name.
   * @param options Optional `signal` and `extraBodyParameters`.
   * @return Object with details about the updated glossary.
   */
  updateMultilingualGlossaryName(
    glossaryToChange: GlossaryId | MultilingualGlossaryInfo,
    name: string,
    options?: BaseRequestOptions,
  ): Promise<MultilingualGlossaryInfo> {
    return mlGlossary.updateMultilingualGlossaryName(this.http, glossaryToChange, name, options);
  }

  /**
   * Merges the entries of a dictionary into the glossary's dictionary of the same language
   * pair, which is created if it does not exist.
   * @param glossary The ID of the glossary, or its MultilingualGlossaryInfo.
   * @param glossaryDict The dictionary with the entries to merge.
   * @param options Optional `signal` and `extraBodyParameters`.
   * @return Object with details about the updated glossary.
   */
  updateMultilingualGlossaryDictionary(
    glossaryToChange: GlossaryId | MultilingualGlossaryInfo,
    glossaryDict: MultilingualGlossaryDictionaryEntries,
    options?: BaseRequestOptions,
  ): Promise<MultilingualGlossaryInfo> {
    return mlGlossary.updateMultilingualGlossaryDictionary(
      this.http,
      glossaryToChange,
      glossaryDict,
      options,
    );
  }

  /**
   * Merges CSV entries into the glossary's dictionary of the given language pair, which is
   * created if it does not exist.
   * @param glossary The ID of the glossary, or its MultilingualGlossaryInfo.
   * @param sourceLanguageCode Source language code of the dictionary.
   * @param targetLanguageCode Target language code of the dictionary.
   * @param csvContent CSV-formatted string containing the entries to merge.
   * @param options Optional `signal` and `extraBodyParameters`.
   * @return Object with details about the updated glossary.
   */
  updateMultilingualGlossaryDictionaryFromCsv(
    glossaryToChange: GlossaryId | MultilingualGlossaryInfo,
    sourceLanguageCode: string,
    targetLanguageCode: string,
    csvContent: string,
    options?: BaseRequestOptions,
  ): Promise<MultilingualGlossaryInfo> {
    return mlGlossary.updateMultilingualGlossaryDictionaryFromCsv(
      this.http,
      glossaryToChange,
      sourceLanguageCode,
      targetLanguageCode,
      csvContent,
      options,
    );
  }

  /**
   * Uploads the given document to DeepL to translate into the target language, waits for the
   * translation to complete, then downloads the translated document into the output stream.
   * The create request is retried only when it was not sent, so a retry never duplicates it.
   * To translate a file by path, use `translateDocument` of `deepl-fetch/fs`.
   * @param input The document content: bytes, a Blob or File, or a stream. Unless it is a File,
   *     `options.filename` must be specified.
   * @param output Stream the translated document is written to; it is closed when the download
   *     completes, and aborted when it fails.
   * @param sourceLang Language code of input document, or null to use auto-detection.
   * @param targetLang Language code of language to translate into.
   * @param options Additional options controlling translation.
   * @return Fulfills with a DocumentStatus object for the completed translation. You can use the
   *     billedCharacters property to check how many characters were billed for the document.
   * @throws {DocumentTranslationError} If any error occurs, including invalid arguments, upload,
   *     translation or download. The `documentHandle` property of the error may be used to
   *     recover the document, and `httpStatusCode` and `shouldRetry` are copied from a
   *     DeepLError cause.
   */
  translateDocument(
    input: BinaryInput,
    output: WritableStream<Uint8Array>,
    sourceLang: SourceLanguageCodeInput | null,
    targetLang: TargetLanguageCodeInput,
    options?: DocumentTranslateOptions,
  ): Promise<DocumentStatus> {
    return documents.translateDocument(this.http, input, output, sourceLang, targetLang, options);
  }

  /**
   * Uploads the given document to DeepL to translate into the target language. Returns a
   * document handle to check the status and download the translated document.
   * The create request is retried only when it was not sent, so a retry never duplicates it.
   * @param input The document content: bytes, a Blob or File, or a stream. Unless it is a File,
   *     `options.filename` must be specified.
   * @param sourceLang Language code of input document, or null to use auto-detection.
   * @param targetLang Language code of language to translate into.
   * @param options Additional options controlling translation.
   * @return Fulfills with DocumentHandle associated with the in-progress translation.
   */
  translateDocumentUpload(
    input: BinaryInput,
    sourceLang: SourceLanguageCodeInput | null,
    targetLang: TargetLanguageCodeInput,
    options?: DocumentTranslateOptions,
  ): Promise<DocumentHandle> {
    return documents.translateDocumentUpload(this.http, input, sourceLang, targetLang, options);
  }

  /**
   * Retrieves the status of the document translation associated with the given document handle.
   * @param handle Document handle associated with document.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @return Fulfills with a DocumentStatus giving the document translation status.
   */
  translateDocumentGetStatus(
    handle: DocumentHandle,
    options?: RequestOptions,
  ): Promise<DocumentStatus> {
    return documents.translateDocumentGetStatus(this.http, handle, options);
  }

  /**
   * Downloads the translated document associated with the given document handle into the
   * output stream. The output is closed when the download completes, and aborted when it fails.
   * @param handle Document handle associated with document.
   * @param output Stream the translated document is written to.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @throws {DocumentNotReadyError} If the document is not ready to be downloaded.
   */
  translateDocumentDownload(
    handle: DocumentHandle,
    output: WritableStream<Uint8Array>,
    options?: RequestOptions,
  ): Promise<void> {
    return documents.translateDocumentDownload(this.http, handle, output, options);
  }

  /**
   * Returns a promise that resolves when the given document translation completes, or rejects
   * if there was an error communicating with the DeepL API or the document translation failed.
   * @param handle Handle to the document translation.
   * @param options Optional `timeoutMs` and `signal`, see {@link WaitOptions}.
   * @return Fulfills with DocumentStatus object for the completed translation.
   * @throws {DeepLError} If the translation failed, or timeoutMs expired.
   */
  translateDocumentWaitUntilDone(
    handle: DocumentHandle,
    options?: WaitOptions,
  ): Promise<DocumentStatus> {
    return documents.translateDocumentWaitUntilDone(this.http, handle, options);
  }

  /**
   * Creates a spoken terms collection with the given name and term lists, one per language.
   * Terms are trimmed and must not be empty or contain newlines or control characters.
   * The create request is retried only when it was not sent, so a retry never duplicates it.
   * @param name Name of the collection.
   * @param termLists The terms of each language.
   * @param options Optional `signal` and `extraBodyParameters`.
   * @return The created collection.
   * @throws {ArgumentError} If a language is empty or a term is invalid.
   */
  createSpokenTerms(
    name: string,
    termLists: SpokenTermsEntries[],
    options?: CreateSpokenTermsOptions,
  ): Promise<SpokenTerms> {
    return spokenTerms.createSpokenTerms(this.http, name, termLists, options);
  }

  /**
   * Lists the spoken terms collections of the account.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  listSpokenTerms(options?: RequestOptions): Promise<SpokenTerms[]> {
    return spokenTerms.listSpokenTerms(this.http, options);
  }

  /**
   * Retrieves a spoken terms collection, excluding the terms.
   * @param collection The ID of the collection, or a SpokenTerms object.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  getSpokenTerms(collection: string | SpokenTerms, options?: RequestOptions): Promise<SpokenTerms> {
    return spokenTerms.getSpokenTerms(this.http, collection, options);
  }

  /**
   * Renames a spoken terms collection and merges term lists into it; only the options that are
   * set are changed.
   * @param collection The ID of the collection, or a SpokenTerms object.
   * @param options The changes, see {@link UpdateSpokenTermsOptions}.
   * @return The updated collection.
   */
  updateSpokenTerms(
    collection: string | SpokenTerms,
    options?: UpdateSpokenTermsOptions,
  ): Promise<SpokenTerms> {
    return spokenTerms.updateSpokenTerms(this.http, collection, options);
  }

  /**
   * Retrieves the terms of one language of a spoken terms collection.
   * @param collection The ID of the collection, or a SpokenTerms object.
   * @param lang Language code of the term list.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  getSpokenTermsEntries(
    collection: string | SpokenTerms,
    lang: string,
    options?: RequestOptions,
  ): Promise<SpokenTermsEntries> {
    return spokenTerms.getSpokenTermsEntries(this.http, collection, lang, options);
  }

  /**
   * Replaces the term list of one language of a spoken terms collection, creating it if the
   * collection has none.
   * @param collection The ID of the collection, or a SpokenTerms object.
   * @param entries The language and its new terms.
   * @param options Optional `signal` and `extraBodyParameters`.
   * @return Information about the replaced term list.
   */
  replaceSpokenTermsList(
    collection: string | SpokenTerms,
    entries: SpokenTermsEntries,
    options?: ReplaceSpokenTermsListOptions,
  ): Promise<SpokenTermsList> {
    return spokenTerms.replaceSpokenTermsList(this.http, collection, entries, options);
  }

  /**
   * Deletes a spoken terms collection.
   * @param collection The ID of the collection, or a SpokenTerms object.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  deleteSpokenTerms(collection: string | SpokenTerms, options?: RequestOptions): Promise<void> {
    return spokenTerms.deleteSpokenTerms(this.http, collection, options);
  }

  /**
   * Deletes the term list of one language of a spoken terms collection.
   * @param collection The ID of the collection, or a SpokenTerms object.
   * @param lang Language code of the term list to delete.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  deleteSpokenTermsList(
    collection: string | SpokenTerms,
    lang: string,
    options?: RequestOptions,
  ): Promise<void> {
    return spokenTerms.deleteSpokenTermsList(this.http, collection, lang, options);
  }

  /**
   * Retrieves a list of all style rules available for the authenticated user.
   * @param page Page number for pagination, 0-indexed (optional).
   * @param pageSize Number of items per page (optional).
   * @param detailed Whether to include detailed configuration rules in the `configuredRules`
   *     property (optional).
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @returns An array of objects containing details about each style rule.
   */
  getAllStyleRules(
    page?: number,
    pageSize?: number,
    detailed?: boolean,
    options?: RequestOptions,
  ): Promise<StyleRuleInfo[]> {
    return styleRules.getAllStyleRules(this.http, page, pageSize, detailed, options);
  }

  /**
   * Creates a style rule list.
   * The create request is retried only when it was not sent, so a retry never duplicates it.
   * @param name Name of the style rule list.
   * @param language Language code of the style rule list.
   * @param configuredRules The predefined rules to enable, with the API's snake_case names:
   *     a map from category to a map from rule to its setting (optional).
   * @param customInstructions Custom instructions of the list (optional).
   * @param options Optional `signal` and `extraBodyParameters`.
   * @returns The created style rule list.
   * @throws {ArgumentError} If the name or language is empty.
   */
  createStyleRule(
    name: string,
    language: string,
    configuredRules?: Record<string, Record<string, string>>,
    customInstructions?: CustomInstructionRequestBody[],
    options?: CreateStyleRuleOptions,
  ): Promise<StyleRuleInfo> {
    return styleRules.createStyleRule(
      this.http,
      name,
      language,
      configuredRules,
      customInstructions,
      options,
    );
  }

  /**
   * Retrieves a style rule list.
   * @param styleRule The ID of the style rule list, or a StyleRuleInfo.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  getStyleRule(
    styleRule: StyleId | StyleRuleInfo,
    options?: RequestOptions,
  ): Promise<StyleRuleInfo> {
    return styleRules.getStyleRule(this.http, styleRule, options);
  }

  /**
   * Renames a style rule list.
   * @param styleRule The ID of the style rule list, or a StyleRuleInfo.
   * @param name The new name.
   * @param options Optional `signal` and `extraBodyParameters`.
   */
  updateStyleRuleName(
    styleRule: StyleId | StyleRuleInfo,
    name: string,
    options?: UpdateStyleRuleNameOptions,
  ): Promise<StyleRuleInfo> {
    return styleRules.updateStyleRuleName(this.http, styleRule, name, options);
  }

  /**
   * Deletes a style rule list.
   * @param styleRule The ID of the style rule list, or a StyleRuleInfo.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  deleteStyleRule(styleRule: StyleId | StyleRuleInfo, options?: RequestOptions): Promise<void> {
    return styleRules.deleteStyleRule(this.http, styleRule, options);
  }

  /**
   * Replaces the predefined rules enabled in a style rule list.
   * @param styleRule The ID of the style rule list, or a StyleRuleInfo.
   * @param configuredRules A map from category to a map from rule to its setting, with the
   *     API's snake_case names.
   * @param options Optional `signal` and `extraBodyParameters`.
   */
  updateStyleRuleConfiguredRules(
    styleRule: StyleId | StyleRuleInfo,
    configuredRules: Record<string, Record<string, string>>,
    options?: UpdateStyleRuleConfiguredRulesOptions,
  ): Promise<StyleRuleInfo> {
    return styleRules.updateStyleRuleConfiguredRules(
      this.http,
      styleRule,
      configuredRules,
      options,
    );
  }

  /**
   * Adds a custom instruction to a style rule list.
   * The create request is retried only when it was not sent, so a retry never duplicates it.
   * @param styleRule The ID of the style rule list, or a StyleRuleInfo.
   * @param label Label of the instruction.
   * @param prompt Prompt text of the instruction.
   * @param sourceLanguage Source language code the instruction applies to (optional).
   * @param options Optional `signal` and `extraBodyParameters`.
   */
  createStyleRuleCustomInstruction(
    styleRule: StyleId | StyleRuleInfo,
    label: string,
    prompt: string,
    sourceLanguage?: string,
    options?: CreateStyleRuleCustomInstructionOptions,
  ): Promise<CustomInstruction> {
    return styleRules.createStyleRuleCustomInstruction(
      this.http,
      styleRule,
      label,
      prompt,
      sourceLanguage,
      options,
    );
  }

  /**
   * Retrieves a custom instruction of a style rule list.
   * @param styleRule The ID of the style rule list, or a StyleRuleInfo.
   * @param instructionId The ID of the instruction, or a CustomInstruction.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  getStyleRuleCustomInstruction(
    styleRule: StyleId | StyleRuleInfo,
    instructionId: string | CustomInstruction,
    options?: RequestOptions,
  ): Promise<CustomInstruction> {
    return styleRules.getStyleRuleCustomInstruction(this.http, styleRule, instructionId, options);
  }

  /**
   * Replaces a custom instruction of a style rule list.
   * @param styleRule The ID of the style rule list, or a StyleRuleInfo.
   * @param instructionId The ID of the instruction, or a CustomInstruction.
   * @param label New label of the instruction.
   * @param prompt New prompt text of the instruction.
   * @param sourceLanguage Source language code the instruction applies to (optional).
   * @param options Optional `signal` and `extraBodyParameters`.
   */
  updateStyleRuleCustomInstruction(
    styleRule: StyleId | StyleRuleInfo,
    instructionId: string | CustomInstruction,
    label: string,
    prompt: string,
    sourceLanguage?: string,
    options?: UpdateStyleRuleCustomInstructionOptions,
  ): Promise<CustomInstruction> {
    return styleRules.updateStyleRuleCustomInstruction(
      this.http,
      styleRule,
      instructionId,
      label,
      prompt,
      sourceLanguage,
      options,
    );
  }

  /**
   * Deletes a custom instruction of a style rule list.
   * @param styleRule The ID of the style rule list, or a StyleRuleInfo.
   * @param instructionId The ID of the instruction, or a CustomInstruction.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  deleteStyleRuleCustomInstruction(
    styleRule: StyleId | StyleRuleInfo,
    instructionId: string | CustomInstruction,
    options?: RequestOptions,
  ): Promise<void> {
    return styleRules.deleteStyleRuleCustomInstruction(
      this.http,
      styleRule,
      instructionId,
      options,
    );
  }

  /**
   * Lists the style profiles of the account.
   * @param page Page number for pagination, 0-indexed (optional).
   * @param pageSize Number of items per page (optional).
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  listStyleProfiles(
    page?: number,
    pageSize?: number,
    options?: RequestOptions,
  ): Promise<StyleProfile[]> {
    return styleProfiles.listStyleProfiles(this.http, page, pageSize, options);
  }

  /**
   * Creates a style profile: a named set of linked glossaries, style rule lists and
   * translation memories.
   * The create request is retried only when it was not sent, so a retry never duplicates it.
   * @param name Name of the style profile.
   * @param options The linked resources and other fields, see {@link CreateStyleProfileOptions}.
   */
  createStyleProfile(name: string, options?: CreateStyleProfileOptions): Promise<StyleProfile> {
    return styleProfiles.createStyleProfile(this.http, name, options);
  }

  /**
   * Retrieves a style profile.
   * @param styleProfile The ID of the style profile, or a StyleProfile.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @throws {ArgumentError} If the ID is empty.
   */
  getStyleProfile(
    styleProfile: string | StyleProfile,
    options?: RequestOptions,
  ): Promise<StyleProfile> {
    return styleProfiles.getStyleProfile(this.http, styleProfile, options);
  }

  /**
   * Updates a style profile; options left undefined are not changed.
   * @param styleProfile The ID of the style profile, or a StyleProfile.
   * @param options The changes, see {@link UpdateStyleProfileOptions}.
   */
  updateStyleProfile(
    styleProfile: string | StyleProfile,
    options?: UpdateStyleProfileOptions,
  ): Promise<StyleProfile> {
    return styleProfiles.updateStyleProfile(this.http, styleProfile, options);
  }

  /**
   * Deletes a style profile.
   * @param styleProfile The ID of the style profile, or a StyleProfile.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  deleteStyleProfile(styleProfile: string | StyleProfile, options?: RequestOptions): Promise<void> {
    return styleProfiles.deleteStyleProfile(this.http, styleProfile, options);
  }

  /**
   * Lists the translation memories of the account.
   * @param page Page number for pagination, 0-indexed (optional).
   * @param pageSize Number of items per page (optional).
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  listTranslationMemories(
    page?: number,
    pageSize?: number,
    options?: RequestOptions,
  ): Promise<TranslationMemoryInfo[]> {
    return tm.listTranslationMemories(this.http, page, pageSize, options);
  }

  /**
   * Retrieves a translation memory.
   * @param translationMemory The ID of the translation memory, or a TranslationMemoryInfo.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  getTranslationMemory(
    translationMemory: TranslationMemoryId | TranslationMemoryInfo,
    options?: RequestOptions,
  ): Promise<TranslationMemoryInfo> {
    return tm.getTranslationMemory(this.http, translationMemory, options);
  }

  /**
   * Lists one page of the segments of a translation memory, optionally filtered by text.
   * @param translationMemory The ID of the translation memory, or a TranslationMemoryInfo.
   * @param options Paging and filter options, see {@link TranslationMemorySegmentsOptions}.
   */
  listTranslationMemorySegments(
    translationMemory: TranslationMemoryId | TranslationMemoryInfo,
    options?: TranslationMemorySegmentsOptions,
  ): Promise<TranslationMemorySegments> {
    return tm.listTranslationMemorySegments(this.http, translationMemory, options);
  }

  /**
   * Deletes a translation memory.
   * @param translationMemory The ID of the translation memory, or a TranslationMemoryInfo.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  deleteTranslationMemory(
    translationMemory: TranslationMemoryId | TranslationMemoryInfo,
    options?: RequestOptions,
  ): Promise<void> {
    return tm.deleteTranslationMemory(this.http, translationMemory, options);
  }

  /**
   * Creates a translation memory import job. Upload the TMX file to the returned uploadUrl with
   * uploadTranslationMemoryFile(), then wait for the job with waitUntilTranslationMemoryJobDone().
   * To do all three in one call, use importTranslationMemory().
   * The create request is retried only when it was not sent, so a retry never duplicates it.
   * @param fileName Name of the TMX file.
   * @param contentLength Size of the file in bytes.
   * @param options Content type, display name, and other options.
   */
  createTranslationMemoryImport(
    fileName: string,
    contentLength: number,
    options?: CreateTranslationMemoryImportOptions,
  ): Promise<TranslationMemoryImport> {
    return tm.createTranslationMemoryImport(this.http, fileName, contentLength, options);
  }

  /**
   * Uploads the TMX file of an import job to its pre-signed upload URL. The request carries
   * neither the auth key nor the custom headers.
   * @param translationMemoryImport The import job, or its upload URL.
   * @param content The file content: bytes, a Blob or a stream.
   * @param contentType MIME type of the file, 'application/xml' by default.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @throws {DeepLError} If the storage rejects the upload; httpStatusCode holds its status.
   */
  uploadTranslationMemoryFile(
    translationMemoryImport: string | TranslationMemoryImport,
    content: BinaryInput,
    contentType = 'application/xml',
    options?: RequestOptions,
  ): Promise<void> {
    return tm.uploadTranslationMemoryFile(
      this.storage,
      translationMemoryImport,
      content,
      contentType,
      options,
    );
  }

  /**
   * Creates a translation memory export job, or reuses a completed one. Wait for the job with
   * waitUntilTranslationMemoryJobDone(), then download it with downloadTranslationMemoryExport().
   * To do all three in one call, use exportTranslationMemory().
   * The create request is retried only when it was not sent, so a retry never duplicates it.
   * @param translationMemory The ID of the translation memory, or a TranslationMemoryInfo.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  createTranslationMemoryExport(
    translationMemory: TranslationMemoryId | TranslationMemoryInfo,
    options?: RequestOptions,
  ): Promise<TranslationMemoryExport> {
    return tm.createTranslationMemoryExport(this.http, translationMemory, options);
  }

  /**
   * Retrieves the status of a translation memory import or export job.
   * @param job The ID of the job, or a TranslationMemoryJob.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  getTranslationMemoryJob(
    job: string | TranslationMemoryJob,
    options?: RequestOptions,
  ): Promise<TranslationMemoryJob> {
    return tm.getTranslationMemoryJob(this.http, job, options);
  }

  /**
   * Polls a translation memory job every 5 seconds until it completes.
   * @param job The ID of the job, or a TranslationMemoryJob.
   * @param options Optional `timeoutMs` and `signal`, or the timeout in milliseconds.
   * @return The completed job.
   * @throws {DeepLError} If the job failed or expired, or the timeout was exceeded.
   */
  waitUntilTranslationMemoryJobDone(
    job: string | TranslationMemoryJob,
    options?: WaitOptions | number,
  ): Promise<TranslationMemoryJob> {
    return tm.waitUntilTranslationMemoryJobDone(this.http, job, options);
  }

  /**
   * Downloads the TMX file of a completed export job into the output stream. The request
   * carries neither the auth key nor the custom headers. The output is closed when the download
   * completes, and aborted when it fails.
   * @param job The completed export job.
   * @param output Stream the TMX file is written to.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @throws {DeepLError} If the job has no download URL, or the storage answers an error.
   */
  downloadTranslationMemoryExport(
    job: Omit<TranslationMemoryJob, 'done' | 'ok' | 'creationTime' | 'updatedTime'>,
    output: WritableStream<Uint8Array>,
    options?: RequestOptions,
  ): Promise<void> {
    return tm.downloadTranslationMemoryExport(this.storage, job, output, options);
  }

  /**
   * Imports a TMX file as a new translation memory: creates the import job, uploads the file,
   * and waits until the job completes. To import a file by path, use
   * `importTranslationMemoryFromFilepath` of `deepl-fetch/fs`.
   * @param input The file content: bytes, a Blob or File, or a stream.
   * @param options The file name (required unless the input is a File or displayName is set),
   *     display name, content type, and waiting options.
   * @return The completed job; its result holds the ID of the new translation memory.
   * @throws {TranslationMemoryJobError} For any failure except cancellation; its jobId and job
   *     allow resuming a job that was created.
   */
  importTranslationMemory(
    input: BinaryInput,
    options?: ImportTranslationMemoryOptions,
  ): Promise<TranslationMemoryJob> {
    return tm.importTranslationMemory(this.tmClients, input, options);
  }

  /**
   * Exports a translation memory as a TMX file into the output stream: creates the export job,
   * waits until it completes, and downloads the file. To export to a file path, use
   * `exportTranslationMemoryToFilepath` of `deepl-fetch/fs`.
   * @param translationMemory The ID of the translation memory, or a TranslationMemoryInfo.
   * @param output Stream the TMX file is written to.
   * @param options Optional `timeoutMs` and `signal`, see {@link WaitOptions}.
   * @return The completed job.
   * @throws {TranslationMemoryJobError} For any failure except cancellation.
   */
  exportTranslationMemory(
    translationMemory: TranslationMemoryId | TranslationMemoryInfo,
    output: WritableStream<Uint8Array>,
    options?: WaitOptions,
  ): Promise<TranslationMemoryJob> {
    return tm.exportTranslationMemory(this.tmClients, translationMemory, output, options);
  }
}
