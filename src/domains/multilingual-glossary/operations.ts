import { mergeExtraBodyParameters } from '../../core/encoding.ts';
import { ArgumentError, NotFoundError } from '../../core/errors.ts';
import type { HttpClient, HttpRequest } from '../../core/http-client.ts';
import { parseResponse } from '../../core/json.ts';
import type { BaseRequestOptions, RequestOptions } from '../../core/request-options.ts';
import type { GlossaryRef } from '../../shared/ids.ts';
import {
  parseDictionaryEntriesList,
  parseDictionaryInfo,
  parseGlossaryInfo,
  parseGlossaryInfoList,
} from './parse.ts';
import {
  csvDictionaryToJson,
  dictionariesToJson,
  glossaryPath,
  requireNonEmpty,
} from './request.ts';
import type {
  CreateMultilingualGlossaryOptions,
  MultilingualGlossaryDictionaryEntries,
  MultilingualGlossaryDictionaryInfo,
  MultilingualGlossaryInfo,
  ReplaceMultilingualGlossaryDictionaryOptions,
  UpdateMultilingualGlossaryOptions,
} from './types.ts';

const GLOSSARY_REQUIRED = 'Parameter "glossary" must not be empty/null';

function jsonBody(
  body: Record<string, unknown>,
  options: BaseRequestOptions | undefined,
): HttpRequest['body'] {
  return { json: mergeExtraBodyParameters(body, options?.extraBodyParameters) };
}

function languagePairQuery(sourceLanguageCode: string, targetLanguageCode: string) {
  requireNonEmpty(sourceLanguageCode, 'sourceLanguageCode');
  requireNonEmpty(targetLanguageCode, 'targetLanguageCode');
  return new URLSearchParams({ source_lang: sourceLanguageCode, target_lang: targetLanguageCode });
}

async function create(
  http: HttpClient,
  body: Record<string, unknown>,
  options: CreateMultilingualGlossaryOptions | undefined,
): Promise<MultilingualGlossaryInfo> {
  const content = await http.request({
    method: 'POST',
    path: '/v3/glossaries',
    body: jsonBody(body, options),
    createsResource: true,
    signal: options?.signal,
  });
  return parseResponse(content, parseGlossaryInfo);
}

async function patch(
  http: HttpClient,
  path: string,
  body: Record<string, unknown>,
  options: BaseRequestOptions | undefined,
): Promise<MultilingualGlossaryInfo> {
  const content = await http.request({
    method: 'PATCH',
    path,
    body: jsonBody(body, options),
    signal: options?.signal,
  });
  return parseResponse(content, parseGlossaryInfo);
}

async function put(
  http: HttpClient,
  path: string,
  body: Record<string, unknown>,
  options: ReplaceMultilingualGlossaryDictionaryOptions | undefined,
): Promise<MultilingualGlossaryDictionaryInfo> {
  const content = await http.request({
    method: 'PUT',
    path: `${path}/dictionaries`,
    body: jsonBody(body, options),
    signal: options?.signal,
  });
  return parseResponse(content, parseDictionaryInfo);
}

export async function createMultilingualGlossary(
  http: HttpClient,
  name: string,
  glossaryDicts: MultilingualGlossaryDictionaryEntries[],
  options?: CreateMultilingualGlossaryOptions,
): Promise<MultilingualGlossaryInfo> {
  if (!name) {
    throw new ArgumentError('glossary name must not be empty');
  }
  if (!glossaryDicts || glossaryDicts.length === 0) {
    throw new ArgumentError('Parameter "glossaryDicts" must not be empty');
  }
  return create(http, { name, dictionaries: dictionariesToJson(glossaryDicts) }, options);
}

export async function createMultilingualGlossaryFromCsv(
  http: HttpClient,
  name: string,
  sourceLanguageCode: string,
  targetLanguageCode: string,
  csvContent: string,
  options?: CreateMultilingualGlossaryOptions,
): Promise<MultilingualGlossaryInfo> {
  requireNonEmpty(name, 'name');
  const dictionary = csvDictionaryToJson(sourceLanguageCode, targetLanguageCode, csvContent);
  return create(http, { name, dictionaries: [dictionary] }, options);
}

export async function getMultilingualGlossary(
  http: HttpClient,
  glossary: GlossaryRef,
  options?: RequestOptions,
): Promise<MultilingualGlossaryInfo> {
  const content = await http.request({
    method: 'GET',
    path: glossaryPath(glossary, 'glossaryId must not be empty'),
    signal: options?.signal,
  });
  return parseResponse(content, parseGlossaryInfo);
}

export async function getMultilingualGlossaryDictionaryEntries(
  http: HttpClient,
  glossary: GlossaryRef,
  sourceLanguageCode: string,
  targetLanguageCode: string,
  options?: RequestOptions,
): Promise<MultilingualGlossaryDictionaryEntries> {
  const path = glossaryPath(glossary, GLOSSARY_REQUIRED);
  const content = await http.request({
    method: 'GET',
    path: `${path}/entries`,
    query: languagePairQuery(sourceLanguageCode, targetLanguageCode),
    signal: options?.signal,
  });
  const [dictionary] = parseResponse(content, parseDictionaryEntriesList);
  if (!dictionary) {
    throw new NotFoundError('Glossary dictionary not found');
  }
  return dictionary;
}

export async function listMultilingualGlossaries(
  http: HttpClient,
  options?: RequestOptions,
): Promise<MultilingualGlossaryInfo[]> {
  const content = await http.request({
    method: 'GET',
    path: '/v3/glossaries',
    signal: options?.signal,
  });
  return parseResponse(content, parseGlossaryInfoList);
}

export async function deleteMultilingualGlossary(
  http: HttpClient,
  glossary: GlossaryRef,
  options?: RequestOptions,
): Promise<void> {
  await http.request({
    method: 'DELETE',
    path: glossaryPath(glossary, 'glossaryId must not be empty'),
    signal: options?.signal,
  });
}

export async function deleteMultilingualGlossaryDictionary(
  http: HttpClient,
  glossary: GlossaryRef,
  sourceLanguageCode: string,
  targetLanguageCode: string,
  options?: RequestOptions,
): Promise<void> {
  const path = glossaryPath(glossary, GLOSSARY_REQUIRED);
  await http.request({
    method: 'DELETE',
    path: `${path}/dictionaries`,
    query: languagePairQuery(sourceLanguageCode, targetLanguageCode),
    signal: options?.signal,
  });
}

export async function replaceMultilingualGlossaryDictionary(
  http: HttpClient,
  glossary: GlossaryRef,
  glossaryDict: MultilingualGlossaryDictionaryEntries,
  options?: ReplaceMultilingualGlossaryDictionaryOptions,
): Promise<MultilingualGlossaryDictionaryInfo> {
  const path = glossaryPath(glossary, GLOSSARY_REQUIRED);
  if (!glossaryDict) {
    throw new ArgumentError('Parameter "glossaryDict" must not be null');
  }
  const [dictionary = {}] = dictionariesToJson([glossaryDict]);
  return put(http, path, dictionary, options);
}

export async function replaceMultilingualGlossaryDictionaryFromCsv(
  http: HttpClient,
  glossary: GlossaryRef,
  sourceLanguageCode: string,
  targetLanguageCode: string,
  csvContent: string,
  options?: ReplaceMultilingualGlossaryDictionaryOptions,
): Promise<MultilingualGlossaryDictionaryInfo> {
  const path = glossaryPath(glossary, GLOSSARY_REQUIRED);
  const dictionary = csvDictionaryToJson(sourceLanguageCode, targetLanguageCode, csvContent);
  return put(http, path, dictionary, options);
}

export async function updateMultilingualGlossary(
  http: HttpClient,
  glossary: GlossaryRef,
  options?: UpdateMultilingualGlossaryOptions,
): Promise<MultilingualGlossaryInfo> {
  const path = glossaryPath(glossary, GLOSSARY_REQUIRED);
  const body: Record<string, unknown> = {};
  if (options?.name !== undefined) {
    body.name = options.name;
  }
  if (options?.dictionaries !== undefined) {
    body.dictionaries = dictionariesToJson(options.dictionaries);
  }
  return patch(http, path, body, options);
}

export async function updateMultilingualGlossaryName(
  http: HttpClient,
  glossary: GlossaryRef,
  name: string,
  options?: BaseRequestOptions,
): Promise<MultilingualGlossaryInfo> {
  const path = glossaryPath(glossary, GLOSSARY_REQUIRED);
  requireNonEmpty(name, 'name');
  return patch(http, path, { name }, options);
}

export async function updateMultilingualGlossaryDictionary(
  http: HttpClient,
  glossary: GlossaryRef,
  glossaryDict: MultilingualGlossaryDictionaryEntries,
  options?: BaseRequestOptions,
): Promise<MultilingualGlossaryInfo> {
  const path = glossaryPath(glossary, GLOSSARY_REQUIRED);
  if (!glossaryDict) {
    throw new ArgumentError('Parameter "glossaryDict" must not be null');
  }
  return patch(http, path, { dictionaries: dictionariesToJson([glossaryDict]) }, options);
}

export async function updateMultilingualGlossaryDictionaryFromCsv(
  http: HttpClient,
  glossary: GlossaryRef,
  sourceLanguageCode: string,
  targetLanguageCode: string,
  csvContent: string,
  options?: BaseRequestOptions,
): Promise<MultilingualGlossaryInfo> {
  const path = glossaryPath(glossary, GLOSSARY_REQUIRED);
  const dictionary = csvDictionaryToJson(sourceLanguageCode, targetLanguageCode, csvContent);
  return patch(http, path, { dictionaries: [dictionary] }, options);
}
