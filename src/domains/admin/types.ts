import type { BaseRequestOptions } from '../../core/request-options.ts';

/**
 * Grouping of the `DeepLAdminClient.getUsageAnalytics()` report:
 * - 'key': usage per API key, see {@link AdminUsageReport.keyUsages}.
 * - 'key_and_day': usage per API key and day, see {@link AdminUsageReport.keyAndDayUsages}.
 * Other strings are sent unchanged.
 */
export type AdminUsageGroupBy = 'key' | 'key_and_day' | (string & Record<never, never>);

/**
 * Aggregation of the `DeepLAdminClient.getCustomTagUsageAnalytics()` report:
 * - 'period': usage over the entire date range.
 * - 'day': usage per day.
 * Other strings are sent unchanged.
 */
export type CustomTagUsageAggregateBy = 'period' | 'day' | (string & Record<never, never>);

/** Options for `DeepLAdminClient.createDeveloperKey()`. */
export interface CreateDeveloperKeyOptions extends BaseRequestOptions {
  /** Label for the new key. The API uses "DeepL API Key" if omitted. */
  label?: string;
}

/** Options for `DeepLAdminClient.deactivateDeveloperKey()`. */
export type DeactivateDeveloperKeyOptions = BaseRequestOptions;

/** Options for `DeepLAdminClient.renameDeveloperKey()`. */
export type RenameDeveloperKeyOptions = BaseRequestOptions;

/** Options for `DeepLAdminClient.setDeveloperKeyUsageLimits()`. */
export type SetDeveloperKeyUsageLimitsOptions = BaseRequestOptions;

/** Usage limits of a developer key. A null limit means unlimited. */
export interface DeveloperKeyUsageLimits {
  /** Maximum number of characters per usage period, or null if unlimited. */
  readonly characters: number | null;
  /** Maximum number of speech-to-text milliseconds per usage period, or null if unlimited. */
  readonly speechToTextMilliseconds: number | null;
  /** Maximum number of speech-to-speech milliseconds per usage period, or null if unlimited. */
  readonly speechToSpeechMilliseconds: number | null;
}

/**
 * Usage limits to change with `DeepLAdminClient.setDeveloperKeyUsageLimits()`. Omitted limits
 * keep their current value, null removes a limit and 0 blocks that usage.
 */
export interface DeveloperKeyUsageLimitsUpdate {
  /**
   * Maximum number of characters per usage period across text translation, document
   * translation and text improvement.
   */
  characters?: number | null;
  /** Maximum number of speech-to-text milliseconds per usage period. */
  speechToTextMilliseconds?: number | null;
  /** Maximum number of speech-to-speech milliseconds per usage period. */
  speechToSpeechMilliseconds?: number | null;
}

/** Information about a developer API key, as returned by the Admin API. */
export interface DeveloperKey {
  /** Unique ID of the key. */
  readonly keyId: string;
  /** Label assigned to the key, undefined if the API returned none. */
  readonly label?: string;
  /** Time when the key was created. */
  readonly creationTime?: Date;
  /** Time when the key was deactivated, undefined if the key is active. */
  readonly deactivatedTime?: Date;
  /** True if the key is deactivated. */
  readonly isDeactivated: boolean;
  /** Usage limits configured for the key, undefined if the API returned none. */
  readonly usageLimits?: DeveloperKeyUsageLimits;
}

/** Usage totals in an admin usage analytics report. */
export interface AdminUsageBreakdown {
  readonly totalCharacters: number;
  readonly textTranslationCharacters: number;
  readonly documentTranslationCharacters: number;
  readonly textImprovementCharacters: number;
  readonly speechToTextMinutes: number;
  /** Speech-to-speech usage in minutes, undefined if the API did not report it. */
  readonly speechToSpeechMinutes?: number;
}

/** Usage of a single API key in an admin usage analytics report. */
export interface KeyUsage {
  /** Masked API key. */
  readonly apiKey: string;
  /** Label of the API key, undefined if the API returned none. */
  readonly apiKeyLabel?: string;
  /** Usage of the API key. */
  readonly usage: AdminUsageBreakdown;
  /** Day of the usage, defined only when grouped by key and day. */
  readonly usageDate?: Date;
}

/**
 * Admin usage analytics report for a date range, as returned by
 * `DeepLAdminClient.getUsageAnalytics()`.
 */
export interface AdminUsageReport {
  /** Usage totals over the whole date range, undefined if the API did not report them. */
  readonly totalUsage?: AdminUsageBreakdown;
  /** First day of the report period, at UTC midnight; undefined if the API did not report it. */
  readonly startDate?: Date;
  /** Last day of the report period, at UTC midnight; undefined if the API did not report it. */
  readonly endDate?: Date;
  /** Grouping as reported by the API, if any: the raw string, for example 'keyAndDay'. */
  readonly groupBy?: string;
  /** Usage per key when grouped by 'key', otherwise empty. */
  readonly keyUsages: KeyUsage[];
  /** Usage per key and day when grouped by 'key_and_day', otherwise empty. */
  readonly keyAndDayUsages: KeyUsage[];
}

/** Usage totals for a custom tag. */
export interface CustomTagUsageBreakdown {
  readonly totalCharacters: number;
  readonly textTranslationCharacters: number;
  readonly textImprovementCharacters: number;
  readonly speechToTextMinutes: number;
  /** Speech-to-speech usage in minutes, undefined if the API did not report it. */
  readonly speechToSpeechMinutes?: number;
}

/** Usage of a single custom tag. */
export interface CustomTagUsage {
  readonly customTag: string;
  readonly breakdown: CustomTagUsageBreakdown;
  /** Day of the usage, defined only when aggregated by 'day'. */
  readonly usageDate?: Date;
}

/**
 * Custom tag usage analytics report for a date range, as returned by
 * `DeepLAdminClient.getCustomTagUsageAnalytics()`.
 */
export interface CustomTagUsageReport {
  /** Aggregation reported by the API. */
  readonly aggregateBy?: string;
  /** First day of the report period, at UTC midnight; undefined if the API did not report it. */
  readonly startDate?: Date;
  /** Last day of the report period, at UTC midnight; undefined if the API did not report it. */
  readonly endDate?: Date;
  /** Page number to request the next page, or undefined if this is the last page. */
  readonly nextPage?: number;
  /** Usage entries per custom tag. */
  readonly usage: CustomTagUsage[];
}
