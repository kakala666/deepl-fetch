import { ArgumentError } from '../../core/errors.ts';
import type { HttpClient } from '../../core/http-client.ts';
import { parseResponse } from '../../core/json.ts';
import type { RequestOptions } from '../../core/request-options.ts';
import {
  parseGlossaryLanguagePairs,
  parseLanguageResources,
  parseLanguageSupportList,
  parseSourceLanguages,
  parseTargetLanguages,
} from './parse.ts';
import type {
  GetLanguagesForResourceOptions,
  GlossaryLanguagePair,
  Language,
  LanguageResource,
  LanguageResourceName,
  LanguageSupport,
} from './types.ts';

function getLanguages(http: HttpClient, resource: string, options?: RequestOptions) {
  return http.request({
    method: 'GET',
    path: '/v3/languages',
    query: new URLSearchParams({ resource }),
    signal: options?.signal,
  });
}

export async function getSourceLanguages(
  http: HttpClient,
  options?: RequestOptions,
): Promise<readonly Language[]> {
  const content = await getLanguages(http, 'translate_text', options);
  return parseResponse(content, parseSourceLanguages);
}

export async function getTargetLanguages(
  http: HttpClient,
  options?: RequestOptions,
): Promise<readonly Language[]> {
  const content = await getLanguages(http, 'translate_text', options);
  return parseResponse(content, parseTargetLanguages);
}

export async function getGlossaryLanguagePairs(
  http: HttpClient,
  options?: RequestOptions,
): Promise<readonly GlossaryLanguagePair[]> {
  const content = await getLanguages(http, 'glossary', options);
  return parseResponse(content, parseGlossaryLanguagePairs);
}

export async function getLanguagesForResource(
  http: HttpClient,
  resource: LanguageResourceName,
  options?: GetLanguagesForResourceOptions,
): Promise<LanguageSupport[]> {
  if (!resource) {
    throw new ArgumentError('resource must be a non-empty string');
  }
  const query = new URLSearchParams({ resource });
  for (const include of options?.include ?? []) {
    query.append('include', include);
  }
  const content = await http.request({
    method: 'GET',
    path: '/v3/languages',
    query,
    signal: options?.signal,
  });
  return parseResponse(content, parseLanguageSupportList);
}

export async function getLanguageResources(
  http: HttpClient,
  options?: RequestOptions,
): Promise<LanguageResource[]> {
  const content = await http.request({
    method: 'GET',
    path: '/v3/languages/resources',
    signal: options?.signal,
  });
  return parseResponse(content, parseLanguageResources);
}
