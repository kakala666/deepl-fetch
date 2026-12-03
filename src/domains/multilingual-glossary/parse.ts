import { GlossaryEntries } from '../../shared/glossary-entries.ts';
import type {
  MultilingualGlossaryDictionaryEntries,
  MultilingualGlossaryDictionaryInfo,
  MultilingualGlossaryInfo,
} from './types.ts';

interface DictionaryInfoApiResponse {
  source_lang: string;
  target_lang: string;
  entry_count: number;
}

interface GlossaryInfoApiResponse {
  glossary_id: string;
  name: string;
  creation_time: string;
  dictionaries: DictionaryInfoApiResponse[];
}

interface DictionaryEntriesApiResponse {
  source_lang: string;
  target_lang: string;
  entries: string;
}

function toDictionaryInfo(obj: DictionaryInfoApiResponse): MultilingualGlossaryDictionaryInfo {
  return {
    sourceLangCode: obj.source_lang,
    targetLangCode: obj.target_lang,
    entryCount: obj.entry_count,
  };
}

function toGlossaryInfo(obj: GlossaryInfoApiResponse): MultilingualGlossaryInfo {
  return {
    glossaryId: obj.glossary_id,
    name: obj.name,
    creationTime: new Date(obj.creation_time),
    dictionaries: obj.dictionaries.map(toDictionaryInfo),
  };
}

export function parseDictionaryInfo(body: unknown): MultilingualGlossaryDictionaryInfo {
  return toDictionaryInfo(body as DictionaryInfoApiResponse);
}

export function parseGlossaryInfo(body: unknown): MultilingualGlossaryInfo {
  return toGlossaryInfo(body as GlossaryInfoApiResponse);
}

export function parseGlossaryInfoList(body: unknown): MultilingualGlossaryInfo[] {
  return (body as { glossaries: GlossaryInfoApiResponse[] }).glossaries.map(toGlossaryInfo);
}

export function parseDictionaryEntriesList(body: unknown): MultilingualGlossaryDictionaryEntries[] {
  return (body as { dictionaries: DictionaryEntriesApiResponse[] }).dictionaries.map((dict) => ({
    sourceLangCode: dict.source_lang,
    targetLangCode: dict.target_lang,
    entries: new GlossaryEntries({ tsv: dict.entries }),
  }));
}
