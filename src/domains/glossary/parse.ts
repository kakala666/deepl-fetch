import type {
  SourceGlossaryLanguageCode,
  TargetGlossaryLanguageCode,
} from '../../shared/language-codes.ts';
import type { GlossaryInfo } from './types.ts';

interface GlossaryInfoApiResponse {
  glossary_id: string;
  name: string;
  ready: boolean;
  source_lang: string;
  target_lang: string;
  creation_time: string;
  entry_count: number;
}

function toGlossaryInfo(obj: GlossaryInfoApiResponse): GlossaryInfo {
  return {
    glossaryId: obj.glossary_id,
    name: obj.name,
    ready: obj.ready,
    sourceLang: obj.source_lang as SourceGlossaryLanguageCode,
    targetLang: obj.target_lang as TargetGlossaryLanguageCode,
    creationTime: new Date(obj.creation_time),
    entryCount: obj.entry_count,
  };
}

export function parseGlossaryInfo(body: unknown): GlossaryInfo {
  return toGlossaryInfo(body as GlossaryInfoApiResponse);
}

export function parseGlossaryInfoList(body: unknown): GlossaryInfo[] {
  return (body as { glossaries: GlossaryInfoApiResponse[] }).glossaries.map(toGlossaryInfo);
}
