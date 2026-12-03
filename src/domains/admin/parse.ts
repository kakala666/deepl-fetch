import { DeepLError } from '../../core/errors.ts';
import type {
  AdminUsageBreakdown,
  AdminUsageReport,
  CustomTagUsage,
  CustomTagUsageBreakdown,
  CustomTagUsageReport,
  DeveloperKey,
  KeyUsage,
} from './types.ts';

// Every field of an Admin API response is treated as possibly missing or malformed.

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function recordList(value: unknown): Json[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function numberOr<T extends number | null | undefined>(value: unknown, fallback: T): number | T {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

const optionalString = (value: unknown) => (typeof value === 'string' ? value : undefined);

/** An optional timestamp; one without a time zone is UTC. Undefined if missing or invalid. */
function optionalUtcTimestamp(value: unknown): Date | undefined {
  if (typeof value !== 'string' || value === '') return undefined;
  const iso = /T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(value) ? `${value}Z` : value;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function toDeveloperKey(value: unknown): DeveloperKey | undefined {
  if (!isRecord(value)) return undefined;
  const keyId = value.key_id;
  if (typeof keyId !== 'string' || keyId.length === 0) return undefined;
  const limits = isRecord(value.usage_limits) ? value.usage_limits : undefined;
  return {
    keyId,
    label: optionalString(value.label),
    creationTime: optionalUtcTimestamp(value.creation_time),
    deactivatedTime: optionalUtcTimestamp(value.deactivated_time),
    isDeactivated: value.is_deactivated === true,
    usageLimits:
      limits === undefined
        ? undefined
        : {
            characters: numberOr(limits.characters, null),
            speechToTextMilliseconds: numberOr(limits.speech_to_text_milliseconds, null),
            speechToSpeechMilliseconds: numberOr(limits.speech_to_speech_milliseconds, null),
          },
  };
}

export function parseDeveloperKey(body: unknown): DeveloperKey {
  const key = toDeveloperKey(body);
  if (key === undefined) {
    throw new DeepLError('Developer key response is missing key_id');
  }
  return key;
}

export function parseDeveloperKeyList(body: unknown): DeveloperKey[] {
  if (!Array.isArray(body)) {
    throw new DeepLError('Developer keys response is not a list');
  }
  return body.map(toDeveloperKey).filter((key): key is DeveloperKey => key !== undefined);
}

function toUsageBreakdown(value: unknown): AdminUsageBreakdown {
  const b = isRecord(value) ? value : {};
  return {
    totalCharacters: numberOr(b.total_characters, 0),
    textTranslationCharacters: numberOr(b.text_translation_characters, 0),
    documentTranslationCharacters: numberOr(b.document_translation_characters, 0),
    textImprovementCharacters: numberOr(b.text_improvement_characters, 0),
    speechToTextMinutes: numberOr(b.speech_to_text_minutes, 0),
    speechToSpeechMinutes: numberOr(b.speech_to_speech_minutes, undefined),
  };
}

function toKeyUsage(obj: Json): KeyUsage {
  return {
    apiKey: optionalString(obj.api_key) ?? '',
    apiKeyLabel: optionalString(obj.api_key_label),
    usage: toUsageBreakdown(obj.usage),
    usageDate: optionalUtcTimestamp(obj.usage_date),
  };
}

/** The report object under `key` of a JSON object response. */
function reportOf(body: unknown, key: string): Json {
  if (!isRecord(body)) {
    throw new DeepLError('Usage analytics response is not a JSON object');
  }
  const report = body[key];
  return isRecord(report) ? report : {};
}

export function parseAdminUsageReport(body: unknown): AdminUsageReport {
  const report = reportOf(body, 'usage_report');
  return {
    totalUsage: isRecord(report.total_usage) ? toUsageBreakdown(report.total_usage) : undefined,
    startDate: optionalUtcTimestamp(report.start_date),
    endDate: optionalUtcTimestamp(report.end_date),
    groupBy: optionalString(report.group_by),
    keyUsages: recordList(report.key_usages).map(toKeyUsage),
    keyAndDayUsages: recordList(report.key_and_day_usages).map(toKeyUsage),
  };
}

function toCustomTagBreakdown(value: unknown): CustomTagUsageBreakdown {
  const b = isRecord(value) ? value : {};
  return {
    totalCharacters: numberOr(b.total_characters, 0),
    textTranslationCharacters: numberOr(b.text_translation_characters, 0),
    textImprovementCharacters: numberOr(b.text_improvement_characters, 0),
    speechToTextMinutes: numberOr(b.speech_to_text_minutes, 0),
    speechToSpeechMinutes: numberOr(b.speech_to_speech_minutes, undefined),
  };
}

function toCustomTagUsage(obj: Json): CustomTagUsage {
  return {
    customTag: optionalString(obj.custom_tag) ?? '',
    breakdown: toCustomTagBreakdown(obj.breakdown),
    usageDate: optionalUtcTimestamp(obj.usage_date),
  };
}

export function parseCustomTagUsageReport(body: unknown): CustomTagUsageReport {
  const report = reportOf(body, 'custom_tag_usage_report');
  return {
    aggregateBy: optionalString(report.aggregate_by),
    startDate: optionalUtcTimestamp(report.start_date),
    endDate: optionalUtcTimestamp(report.end_date),
    nextPage: typeof report.next_page === 'number' ? report.next_page : undefined,
    usage: recordList(report.usage).map(toCustomTagUsage),
  };
}
