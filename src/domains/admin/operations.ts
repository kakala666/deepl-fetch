import { mergeExtraBodyParameters } from '../../core/encoding.ts';
import { ArgumentError } from '../../core/errors.ts';
import type { HttpClient } from '../../core/http-client.ts';
import { parseResponse } from '../../core/json.ts';
import type { BaseRequestOptions, RequestOptions } from '../../core/request-options.ts';
import {
  parseAdminUsageReport,
  parseCustomTagUsageReport,
  parseDeveloperKey,
  parseDeveloperKeyList,
} from './parse.ts';
import type {
  AdminUsageGroupBy,
  AdminUsageReport,
  CreateDeveloperKeyOptions,
  CustomTagUsageAggregateBy,
  CustomTagUsageReport,
  DeactivateDeveloperKeyOptions,
  DeveloperKey,
  DeveloperKeyUsageLimitsUpdate,
  RenameDeveloperKeyOptions,
  SetDeveloperKeyUsageLimitsOptions,
} from './types.ts';

/** A Date as its UTC day, or a YYYY-MM-DD string checked to be a real day. */
function formatDate(date: Date | string): string {
  if (typeof date === 'string') {
    const parsed = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().substring(0, 10) !== date) {
      throw new ArgumentError(`Invalid date '${date}', expected format YYYY-MM-DD`);
    }
    return date;
  }
  if (Number.isNaN(date.getTime())) {
    throw new ArgumentError('Invalid date, expected a valid Date or a YYYY-MM-DD string');
  }
  return date.toISOString().substring(0, 10);
}

function dateRange(startDate: Date | string, endDate: Date | string): URLSearchParams {
  return new URLSearchParams({ start_date: formatDate(startDate), end_date: formatDate(endDate) });
}

function keyIdOf(key: string | DeveloperKey): string {
  const keyId = typeof key === 'string' ? key : key?.keyId;
  if (!keyId) {
    throw new ArgumentError('key must be a non-empty key ID or a DeveloperKey');
  }
  return keyId;
}

function json(body: Record<string, unknown>, options: BaseRequestOptions | undefined) {
  return { json: mergeExtraBodyParameters(body, options?.extraBodyParameters) };
}

export async function getUsageAnalytics(
  http: HttpClient,
  startDate: Date | string,
  endDate: Date | string,
  groupBy?: AdminUsageGroupBy,
  options?: RequestOptions,
): Promise<AdminUsageReport> {
  const query = dateRange(startDate, endDate);
  if (groupBy !== undefined) query.append('group_by', groupBy);
  const content = await http.request({
    method: 'GET',
    path: '/v2/admin/analytics',
    query,
    signal: options?.signal,
  });
  return parseResponse(content, parseAdminUsageReport);
}

export async function getCustomTagUsageAnalytics(
  http: HttpClient,
  startDate: Date | string,
  endDate: Date | string,
  aggregateBy?: CustomTagUsageAggregateBy,
  page?: number,
  options?: RequestOptions,
): Promise<CustomTagUsageReport> {
  const query = dateRange(startDate, endDate);
  if (aggregateBy !== undefined) query.append('aggregate_by', aggregateBy);
  if (page !== undefined) query.append('page', String(page));
  const content = await http.request({
    method: 'GET',
    path: '/v2/admin/analytics/custom-tags',
    query,
    signal: options?.signal,
  });
  return parseResponse(content, parseCustomTagUsageReport);
}

export async function createDeveloperKey(
  http: HttpClient,
  options?: CreateDeveloperKeyOptions,
): Promise<DeveloperKey> {
  const body: Record<string, unknown> = {};
  if (options?.label !== undefined) body.label = options.label;
  const content = await http.request({
    method: 'POST',
    path: '/v2/admin/developer-keys',
    body: json(body, options),
    createsResource: true,
    signal: options?.signal,
  });
  return parseResponse(content, parseDeveloperKey);
}

export async function listDeveloperKeys(
  http: HttpClient,
  options?: RequestOptions,
): Promise<DeveloperKey[]> {
  const content = await http.request({
    method: 'GET',
    path: '/v2/admin/developer-keys',
    signal: options?.signal,
  });
  return parseResponse(content, parseDeveloperKeyList);
}

async function putDeveloperKey(
  http: HttpClient,
  action: 'deactivate' | 'label' | 'limits',
  body: Record<string, unknown>,
  options: BaseRequestOptions | undefined,
): Promise<DeveloperKey> {
  const content = await http.request({
    method: 'PUT',
    path: `/v2/admin/developer-keys/${action}`,
    body: json(body, options),
    signal: options?.signal,
  });
  return parseResponse(content, parseDeveloperKey);
}

export async function deactivateDeveloperKey(
  http: HttpClient,
  key: string | DeveloperKey,
  options?: DeactivateDeveloperKeyOptions,
): Promise<DeveloperKey> {
  return putDeveloperKey(http, 'deactivate', { key_id: keyIdOf(key) }, options);
}

export async function renameDeveloperKey(
  http: HttpClient,
  key: string | DeveloperKey,
  label: string,
  options?: RenameDeveloperKeyOptions,
): Promise<DeveloperKey> {
  return putDeveloperKey(http, 'label', { key_id: keyIdOf(key), label }, options);
}

export async function setDeveloperKeyUsageLimits(
  http: HttpClient,
  key: string | DeveloperKey,
  limits: DeveloperKeyUsageLimitsUpdate,
  options?: SetDeveloperKeyUsageLimitsOptions,
): Promise<DeveloperKey> {
  const body: Record<string, unknown> = { key_id: keyIdOf(key) };
  if (limits?.characters !== undefined) body.characters = limits.characters;
  if (limits?.speechToTextMilliseconds !== undefined) {
    body.speech_to_text_milliseconds = limits.speechToTextMilliseconds;
  }
  if (limits?.speechToSpeechMilliseconds !== undefined) {
    body.speech_to_speech_milliseconds = limits.speechToSpeechMilliseconds;
  }
  return putDeveloperKey(http, 'limits', body, options);
}
