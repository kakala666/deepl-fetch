import { standardizeLanguageCode } from '../../shared/language.ts';
import type {
  SourceGlossaryLanguageCode,
  TargetGlossaryLanguageCode,
} from '../../shared/language-codes.ts';
import type {
  GlossaryLanguagePair,
  Language,
  LanguageFeature,
  LanguageResource,
  LanguageSupport,
  ResourceFeature,
} from './types.ts';

/** One entry of the /v3/languages/resources response. */
interface LanguageResourceApiResponse {
  name: string;
  features?: {
    name: string;
    needs_source_support?: boolean;
    needs_target_support?: boolean;
  }[];
}

/** One entry of the /v3/languages response. */
interface LanguageApiResponse {
  lang: string;
  name: string;
  usable_as_source: boolean;
  usable_as_target: boolean;
  status: string;
  features?: Record<string, unknown>;
}

/** The languages of `GET /v3/languages?resource=translate_text` usable as a source language. */
export function parseSourceLanguages(body: unknown): Language[] {
  return (body as LanguageApiResponse[])
    .filter((lang) => lang.usable_as_source)
    .map((lang) => ({ name: lang.name, code: standardizeLanguageCode(lang.lang) }));
}

/**
 * The languages of `GET /v3/languages?resource=translate_text` usable as a target language.
 * Always includes supportsFormality, matching the historical /v2/languages target response.
 */
export function parseTargetLanguages(body: unknown): Language[] {
  return (body as LanguageApiResponse[])
    .filter((lang) => lang.usable_as_target)
    .map((lang) => ({
      name: lang.name,
      code: standardizeLanguageCode(lang.lang),
      supportsFormality: 'formality' in (lang.features ?? {}),
    }));
}

/**
 * The cross-product of the glossary source and target languages of
 * `GET /v3/languages?resource=glossary`, excluding self-pairs. Codes are kept as returned by the
 * API (lowercase), matching the historical /v2/glossary-language-pairs response.
 */
export function parseGlossaryLanguagePairs(body: unknown): GlossaryLanguagePair[] {
  const langs = body as LanguageApiResponse[];
  const sourceLangs = langs.filter((lang) => lang.usable_as_source).map((lang) => lang.lang);
  const targetLangs = langs.filter((lang) => lang.usable_as_target).map((lang) => lang.lang);
  const pairs: GlossaryLanguagePair[] = [];
  for (const sourceLang of sourceLangs) {
    for (const targetLang of targetLangs) {
      if (sourceLang === targetLang) continue;
      pairs.push({
        sourceLang: sourceLang as SourceGlossaryLanguageCode,
        targetLang: targetLang as TargetGlossaryLanguageCode,
      });
    }
  }
  return pairs;
}

/** The resources of `GET /v3/languages/resources`, with their features keyed by name. */
export function parseLanguageResources(body: unknown): LanguageResource[] {
  return (body as LanguageResourceApiResponse[]).map((resource) => {
    const features: Record<string, ResourceFeature> = {};
    for (const feature of resource.features ?? []) {
      features[feature.name] = {
        name: feature.name,
        needsSourceSupport: feature.needs_source_support === true,
        needsTargetSupport: feature.needs_target_support === true,
      };
    }
    return { name: resource.name, features };
  });
}

/** The languages of `GET /v3/languages` for any resource. Codes are kept as returned. */
export function parseLanguageSupportList(body: unknown): LanguageSupport[] {
  return (body as LanguageApiResponse[]).map((lang) => {
    const features: Record<string, LanguageFeature> = {};
    for (const [name, feature] of Object.entries(lang.features ?? {})) {
      features[name] = { status: (feature as { status: string }).status };
    }
    return {
      code: lang.lang,
      name: lang.name,
      status: lang.status,
      usableAsSource: lang.usable_as_source,
      usableAsTarget: lang.usable_as_target,
      features,
    };
  });
}
