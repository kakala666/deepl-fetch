import { type BinaryInput, readAsText } from '../../core/binary.ts';
import { ArgumentError } from '../../core/errors.ts';
import type { HttpClient } from '../../core/http-client.ts';
import { parseResponse } from '../../core/json.ts';
import type { RequestOptions } from '../../core/request-options.ts';
import { GlossaryEntries } from '../../shared/glossary-entries.ts';
import { extractGlossaryId, type GlossaryId, type GlossaryRef } from '../../shared/ids.ts';
import { nonRegionalLanguageCode } from '../../shared/language.ts';
import type { LanguageCodeInput } from '../../shared/language-codes.ts';
import { parseGlossaryInfo, parseGlossaryInfoList } from './parse.ts';
import type { GlossaryInfo } from './types.ts';

async function createGlossaryWithEntries(
  http: HttpClient,
  name: string,
  sourceLang: LanguageCodeInput,
  targetLang: LanguageCodeInput,
  entriesFormat: 'tsv' | 'csv',
  entries: string,
  options?: RequestOptions,
): Promise<GlossaryInfo> {
  if (name.length === 0) {
    throw new ArgumentError('glossary name must be a non-empty string');
  }
  const content = await http.request({
    method: 'POST',
    path: '/v2/glossaries',
    body: {
      json: {
        name,
        // Glossaries are only supported for base language types
        source_lang: nonRegionalLanguageCode(sourceLang),
        target_lang: nonRegionalLanguageCode(targetLang),
        entries_format: entriesFormat,
        entries,
      },
    },
    createsResource: true,
    signal: options?.signal,
  });
  return parseResponse(content, parseGlossaryInfo);
}

export async function createGlossary(
  http: HttpClient,
  name: string,
  sourceLang: LanguageCodeInput,
  targetLang: LanguageCodeInput,
  entries: GlossaryEntries,
  options?: RequestOptions,
): Promise<GlossaryInfo> {
  if (Object.keys(entries.entries()).length === 0) {
    throw new ArgumentError('glossary entries must not be empty');
  }
  const tsv = entries.toTsv();
  return createGlossaryWithEntries(http, name, sourceLang, targetLang, 'tsv', tsv, options);
}

export async function createGlossaryWithCsv(
  http: HttpClient,
  name: string,
  sourceLang: LanguageCodeInput,
  targetLang: LanguageCodeInput,
  csvContent: BinaryInput,
  options?: RequestOptions,
): Promise<GlossaryInfo> {
  const csv = await readAsText(csvContent, 'csvContent');
  return createGlossaryWithEntries(http, name, sourceLang, targetLang, 'csv', csv, options);
}

export async function getGlossary(
  http: HttpClient,
  glossaryId: GlossaryId,
  options?: RequestOptions,
): Promise<GlossaryInfo> {
  const content = await http.request({
    method: 'GET',
    path: `/v2/glossaries/${encodeURIComponent(glossaryId)}`,
    signal: options?.signal,
  });
  return parseResponse(content, parseGlossaryInfo);
}

export async function listGlossaries(
  http: HttpClient,
  options?: RequestOptions,
): Promise<GlossaryInfo[]> {
  const content = await http.request({
    method: 'GET',
    path: '/v2/glossaries',
    signal: options?.signal,
  });
  return parseResponse(content, parseGlossaryInfoList);
}

export async function getGlossaryEntries(
  http: HttpClient,
  glossary: GlossaryRef,
  options?: RequestOptions,
): Promise<GlossaryEntries> {
  const glossaryId = encodeURIComponent(extractGlossaryId(glossary));
  const content = await http.request({
    method: 'GET',
    path: `/v2/glossaries/${glossaryId}/entries`,
    signal: options?.signal,
  });
  return new GlossaryEntries({ tsv: content });
}

export async function deleteGlossary(
  http: HttpClient,
  glossary: GlossaryRef,
  options?: RequestOptions,
): Promise<void> {
  await http.request({
    method: 'DELETE',
    path: `/v2/glossaries/${encodeURIComponent(extractGlossaryId(glossary))}`,
    signal: options?.signal,
  });
}
