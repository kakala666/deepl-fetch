import type { StyleProfile } from './types.ts';

interface StyleProfileApiResponse {
  style_profile_id?: string;
  name?: string;
  description?: unknown;
  industry?: unknown;
  glossary_ids?: unknown;
  style_rule_ids?: unknown;
  translation_memory_ids?: unknown;
  glossary_priority_order_enabled?: unknown;
  creation_time?: unknown;
  updated_time?: unknown;
}

const optionalString = (value: unknown) => (typeof value === 'string' ? value : undefined);

function idList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

function toStyleProfile(obj: StyleProfileApiResponse): StyleProfile {
  return {
    styleProfileId: obj.style_profile_id ?? '',
    name: obj.name ?? '',
    description: optionalString(obj.description),
    industry: optionalString(obj.industry),
    glossaryIds: idList(obj.glossary_ids),
    styleRuleIds: idList(obj.style_rule_ids),
    translationMemoryIds: idList(obj.translation_memory_ids),
    glossaryPriorityOrderEnabled: obj.glossary_priority_order_enabled === true,
    // Required on the wire; a missing or malformed value gives an invalid Date, never a throw
    creationTime: new Date(optionalString(obj.creation_time) ?? Number.NaN),
    updatedTime: new Date(optionalString(obj.updated_time) ?? Number.NaN),
  };
}

export function parseStyleProfile(body: unknown): StyleProfile {
  return toStyleProfile(body as StyleProfileApiResponse);
}

/** The style profiles of a list response, skipping entries that are not objects. */
export function parseStyleProfileList(body: unknown): StyleProfile[] {
  const list = (body as { style_profiles?: unknown } | null)?.style_profiles;
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => typeof item === 'object' && item !== null && !Array.isArray(item))
    .map((item) => toStyleProfile(item as StyleProfileApiResponse));
}
