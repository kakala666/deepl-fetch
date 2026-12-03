import { mergeExtraBodyParameters } from '../../core/encoding.ts';
import type { HttpClient } from '../../core/http-client.ts';
import { parseResponse } from '../../core/json.ts';
import type { RequestOptions } from '../../core/request-options.ts';
import {
  extractGlossaryId,
  extractStyleProfileId,
  type StyleProfileRef,
} from '../../shared/ids.ts';
import { parseStyleProfile, parseStyleProfileList } from './parse.ts';
import type {
  CreateStyleProfileOptions,
  StyleProfile,
  UpdateStyleProfileOptions,
} from './types.ts';

function profilePath(styleProfile: StyleProfileRef): string {
  return `/v3/style_profiles/${encodeURIComponent(extractStyleProfileId(styleProfile))}`;
}

/** The body fields of the set options; '' and [] are sent, as they clear or unlink in an update. */
function profileFields(options: CreateStyleProfileOptions | undefined): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (options === undefined) return body;
  if (options.description !== undefined) body.description = options.description;
  if (options.industry !== undefined) body.industry = options.industry;
  if (options.glossaryIds !== undefined) {
    body.glossary_ids = options.glossaryIds.map(extractGlossaryId);
  }
  if (options.styleRuleIds !== undefined) {
    body.style_rule_ids = options.styleRuleIds.map((rule) =>
      typeof rule === 'string' ? rule : rule.styleId,
    );
  }
  if (options.translationMemoryIds !== undefined) {
    body.translation_memory_ids = options.translationMemoryIds.map((memory) =>
      typeof memory === 'string' ? memory : memory.translationMemoryId,
    );
  }
  if (options.glossaryPriorityOrderEnabled !== undefined) {
    body.glossary_priority_order_enabled = options.glossaryPriorityOrderEnabled;
  }
  return body;
}

export async function listStyleProfiles(
  http: HttpClient,
  page?: number,
  pageSize?: number,
  options?: RequestOptions,
): Promise<StyleProfile[]> {
  const query = new URLSearchParams();
  if (page !== undefined) query.append('page', String(page));
  if (pageSize !== undefined) query.append('page_size', String(pageSize));
  const content = await http.request({
    method: 'GET',
    path: '/v3/style_profiles',
    query,
    signal: options?.signal,
  });
  return parseResponse(content, parseStyleProfileList);
}

export async function createStyleProfile(
  http: HttpClient,
  name: string,
  options?: CreateStyleProfileOptions,
): Promise<StyleProfile> {
  const body = { name, ...profileFields(options) };
  const content = await http.request({
    method: 'POST',
    path: '/v3/style_profiles',
    body: { json: mergeExtraBodyParameters(body, options?.extraBodyParameters) },
    createsResource: true,
    signal: options?.signal,
  });
  return parseResponse(content, parseStyleProfile);
}

export async function getStyleProfile(
  http: HttpClient,
  styleProfile: StyleProfileRef,
  options?: RequestOptions,
): Promise<StyleProfile> {
  const content = await http.request({
    method: 'GET',
    path: profilePath(styleProfile),
    signal: options?.signal,
  });
  return parseResponse(content, parseStyleProfile);
}

export async function updateStyleProfile(
  http: HttpClient,
  styleProfile: StyleProfileRef,
  options?: UpdateStyleProfileOptions,
): Promise<StyleProfile> {
  const path = profilePath(styleProfile);
  const fields = profileFields(options);
  if (options?.name !== undefined) fields.name = options.name;
  const content = await http.request({
    method: 'PATCH',
    path,
    body: { json: mergeExtraBodyParameters(fields, options?.extraBodyParameters) },
    signal: options?.signal,
  });
  return parseResponse(content, parseStyleProfile);
}

export async function deleteStyleProfile(
  http: HttpClient,
  styleProfile: StyleProfileRef,
  options?: RequestOptions,
): Promise<void> {
  await http.request({
    method: 'DELETE',
    path: profilePath(styleProfile),
    signal: options?.signal,
  });
}
