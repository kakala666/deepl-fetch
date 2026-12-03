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
import type { RequestOptions } from '../core/request-options.ts';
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
import * as translate from '../domains/translate/operations.ts';
import type { TextResult, TranslateTextOptions } from '../domains/translate/types.ts';
import * as usage from '../domains/usage/operations.ts';
import type { Usage } from '../domains/usage/types.ts';
import * as write from '../domains/write/operations.ts';
import type {
  CorrectTextOptions,
  RephraseTextOptions,
  WriteResult,
} from '../domains/write/types.ts';
import type { GlossaryEntries } from '../shared/glossary-entries.ts';
import type { GlossaryId } from '../shared/ids.ts';
import type {
  LanguageCodeInput,
  SourceLanguageCodeInput,
  TargetLanguageCodeInput,
} from '../shared/language-codes.ts';

export class DeepLClient {
  private readonly http: HttpClient;

  constructor(authKey: string, options: DeepLClientOptions = {}) {
    const key = authKey.trim();
    if (key === '') {
      throw new ArgumentError('authKey must be a non-empty string');
    }
    this.http = new HttpClient({
      serverUrl: resolveServerUrl(key, options.serverUrl),
      headers: buildRequestHeaders(key, options),
      maxRetries: resolveMaxRetries(options.maxRetries),
      minTimeout: options.minTimeout ?? DEFAULT_MIN_TIMEOUT,
      fetch: options.fetch ?? globalThis.fetch,
      clock: clockFrom(options),
      logger: options.logger ?? silentLogger,
    });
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
}
