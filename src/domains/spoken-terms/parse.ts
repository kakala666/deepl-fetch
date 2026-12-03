import type { SpokenTerms, SpokenTermsEntries, SpokenTermsList } from './types.ts';

interface SpokenTermsListApiResponse {
  lang: string;
  entry_count: number;
}

interface SpokenTermsApiResponse {
  spoken_terms_id: string;
  name: string;
  creation_time: string;
  term_lists?: SpokenTermsListApiResponse[];
}

function toSpokenTermsList(obj: SpokenTermsListApiResponse): SpokenTermsList {
  return { lang: obj.lang, entryCount: obj.entry_count };
}

function toSpokenTerms(obj: SpokenTermsApiResponse): SpokenTerms {
  return {
    spokenTermsId: obj.spoken_terms_id,
    name: obj.name,
    creationTime: new Date(obj.creation_time),
    termLists: (obj.term_lists ?? []).map(toSpokenTermsList),
  };
}

export function parseSpokenTerms(body: unknown): SpokenTerms {
  return toSpokenTerms(body as SpokenTermsApiResponse);
}

export function parseSpokenTermsArray(body: unknown): SpokenTerms[] {
  return ((body as { spoken_terms?: SpokenTermsApiResponse[] }).spoken_terms ?? []).map(
    toSpokenTerms,
  );
}

export function parseSpokenTermsList(body: unknown): SpokenTermsList {
  return toSpokenTermsList(body as SpokenTermsListApiResponse);
}

/** The newline-separated entries are split into terms, dropping empty lines. */
export function parseSpokenTermsEntries(body: unknown): SpokenTermsEntries {
  const obj = body as { lang: string; entries?: string };
  return {
    lang: obj.lang,
    entries: (obj.entries ?? '').split('\n').filter((term) => term.length > 0),
  };
}
