import { mergeExtraBodyParameters } from '../../core/encoding.ts';
import { ArgumentError } from '../../core/errors.ts';
import type { HttpClient } from '../../core/http-client.ts';
import { parseResponse } from '../../core/json.ts';
import type { RequestOptions } from '../../core/request-options.ts';
import { GlossaryEntries } from '../../shared/glossary-entries.ts';
import { checkLanguageCode } from '../../shared/language.ts';
import {
  parseSpokenTerms,
  parseSpokenTermsArray,
  parseSpokenTermsEntries,
  parseSpokenTermsList,
} from './parse.ts';
import type {
  CreateSpokenTermsOptions,
  ReplaceSpokenTermsListOptions,
  SpokenTerms,
  SpokenTermsEntries,
  SpokenTermsList,
  UpdateSpokenTermsOptions,
} from './types.ts';

export type SpokenTermsRef = string | { readonly spokenTermsId: string };

/** The encoded path of a collection; throws ArgumentError if its ID is empty or missing. */
function collectionPath(spokenTerms: SpokenTermsRef): string {
  const id = typeof spokenTerms === 'string' ? spokenTerms : spokenTerms?.spokenTermsId;
  if (!id) {
    throw new ArgumentError('Parameter "spokenTerms" must not be empty');
  }
  return `/v3/spoken-terms/${encodeURIComponent(id)}`;
}

/** A term list as sent: terms trimmed, validated, and joined with newlines. */
function termListToJson(entries: SpokenTermsEntries): Record<string, unknown> {
  const lang = checkLanguageCode(entries.lang, 'lang');
  // Terms are sent newline-separated, so a newline inside a term would split it.
  const terms = entries.entries.map((term) => term.trim());
  for (const term of terms) GlossaryEntries.validateGlossaryTerm(term);
  return { lang, entries: terms.join('\n') };
}

export async function createSpokenTerms(
  http: HttpClient,
  name: string,
  termLists: SpokenTermsEntries[],
  options?: CreateSpokenTermsOptions,
): Promise<SpokenTerms> {
  const body = { name, term_lists: termLists.map(termListToJson) };
  const content = await http.request({
    method: 'POST',
    path: '/v3/spoken-terms',
    body: { json: mergeExtraBodyParameters(body, options?.extraBodyParameters) },
    createsResource: true,
    signal: options?.signal,
  });
  return parseResponse(content, parseSpokenTerms);
}

export async function listSpokenTerms(
  http: HttpClient,
  options?: RequestOptions,
): Promise<SpokenTerms[]> {
  const content = await http.request({
    method: 'GET',
    path: '/v3/spoken-terms',
    signal: options?.signal,
  });
  return parseResponse(content, parseSpokenTermsArray);
}

export async function getSpokenTerms(
  http: HttpClient,
  spokenTerms: SpokenTermsRef,
  options?: RequestOptions,
): Promise<SpokenTerms> {
  const content = await http.request({
    method: 'GET',
    path: collectionPath(spokenTerms),
    signal: options?.signal,
  });
  return parseResponse(content, parseSpokenTerms);
}

export async function updateSpokenTerms(
  http: HttpClient,
  spokenTerms: SpokenTermsRef,
  options?: UpdateSpokenTermsOptions,
): Promise<SpokenTerms> {
  const path = collectionPath(spokenTerms);
  const body: Record<string, unknown> = {};
  if (options?.name !== undefined) {
    body.name = options.name;
  }
  if (options?.termLists !== undefined) {
    body.term_lists = options.termLists.map(termListToJson);
  }
  const content = await http.request({
    method: 'PATCH',
    path,
    body: { json: mergeExtraBodyParameters(body, options?.extraBodyParameters) },
    signal: options?.signal,
  });
  return parseResponse(content, parseSpokenTerms);
}

export async function getSpokenTermsEntries(
  http: HttpClient,
  spokenTerms: SpokenTermsRef,
  lang: string,
  options?: RequestOptions,
): Promise<SpokenTermsEntries> {
  const path = collectionPath(spokenTerms);
  const content = await http.request({
    method: 'GET',
    path: `${path}/entries`,
    query: new URLSearchParams({ lang: checkLanguageCode(lang, 'lang') }),
    signal: options?.signal,
  });
  return parseResponse(content, parseSpokenTermsEntries);
}

export async function replaceSpokenTermsList(
  http: HttpClient,
  spokenTerms: SpokenTermsRef,
  entries: SpokenTermsEntries,
  options?: ReplaceSpokenTermsListOptions,
): Promise<SpokenTermsList> {
  const path = collectionPath(spokenTerms);
  const content = await http.request({
    method: 'PUT',
    path: `${path}/term-lists`,
    body: {
      json: mergeExtraBodyParameters(termListToJson(entries), options?.extraBodyParameters),
    },
    signal: options?.signal,
  });
  return parseResponse(content, parseSpokenTermsList);
}

export async function deleteSpokenTerms(
  http: HttpClient,
  spokenTerms: SpokenTermsRef,
  options?: RequestOptions,
): Promise<void> {
  await http.request({
    method: 'DELETE',
    path: collectionPath(spokenTerms),
    signal: options?.signal,
  });
}

export async function deleteSpokenTermsList(
  http: HttpClient,
  spokenTerms: SpokenTermsRef,
  lang: string,
  options?: RequestOptions,
): Promise<void> {
  const path = collectionPath(spokenTerms);
  await http.request({
    method: 'DELETE',
    path: `${path}/term-lists`,
    query: new URLSearchParams({ lang: checkLanguageCode(lang, 'lang') }),
    signal: options?.signal,
  });
}
