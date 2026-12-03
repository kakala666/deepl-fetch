import type { HttpClient } from '../core/http-client.ts';
import type { HttpClientOptions } from '../core/options.ts';
import type { RequestOptions } from '../core/request-options.ts';
import * as admin from '../domains/admin/operations.ts';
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
} from '../domains/admin/types.ts';
import { checkAuthKey, createHttpClients } from './http.ts';

/** Options that can be specified when constructing a DeepLAdminClient. */
export interface DeepLAdminClientOptions extends HttpClientOptions {
  /**
   * Base URL of the DeepL API, can be overridden for example for testing purposes. Must be an
   * absolute http/https URL; a path prefix is kept. Defaults to https://api.deepl.com, as the
   * Admin API is only available there.
   */
  serverUrl?: string;
}

/** The Admin API is only available on the Pro API server, whatever the key. */
const ADMIN_SERVER_URL = 'https://api.deepl.com';

/** Wrapper for the DeepL Admin API: usage analytics and developer key management. */
export class DeepLAdminClient {
  private readonly http: HttpClient;

  /**
   * Construct a DeepLAdminClient using your admin key. This does not connect to the API, and
   * returns immediately.
   * @param adminKey Admin key as specified in your account.
   * @param options Additional options controlling the client behaviour.
   * @throws {ArgumentError} If the admin key is empty or an option is invalid.
   */
  constructor(adminKey: string, options: DeepLAdminClientOptions = {}) {
    const key = checkAuthKey(adminKey, 'adminKey');
    this.http = createHttpClients(key, options.serverUrl ?? ADMIN_SERVER_URL, options).api;
  }

  /**
   * Retrieves the usage of the organization between two days, optionally grouped per key or
   * per key and day.
   * @param startDate First day of the report, a Date (its UTC day) or a YYYY-MM-DD string.
   * @param endDate Last day of the report, a Date (its UTC day) or a YYYY-MM-DD string.
   * @param groupBy Optional grouping, see {@link AdminUsageGroupBy}.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @throws {ArgumentError} If a date is invalid.
   */
  getUsageAnalytics(
    startDate: Date | string,
    endDate: Date | string,
    groupBy?: AdminUsageGroupBy,
    options?: RequestOptions,
  ): Promise<AdminUsageReport> {
    return admin.getUsageAnalytics(this.http, startDate, endDate, groupBy, options);
  }

  /**
   * Retrieves the usage per custom tag between two days, one page at a time.
   * @param startDate First day of the report, a Date (its UTC day) or a YYYY-MM-DD string.
   * @param endDate Last day of the report, a Date (its UTC day) or a YYYY-MM-DD string.
   * @param aggregateBy Optional aggregation, see {@link CustomTagUsageAggregateBy}.
   * @param page Page to retrieve, as given by nextPage of the previous page (optional).
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   * @throws {ArgumentError} If a date is invalid.
   */
  getCustomTagUsageAnalytics(
    startDate: Date | string,
    endDate: Date | string,
    aggregateBy?: CustomTagUsageAggregateBy,
    page?: number,
    options?: RequestOptions,
  ): Promise<CustomTagUsageReport> {
    return admin.getCustomTagUsageAnalytics(
      this.http,
      startDate,
      endDate,
      aggregateBy,
      page,
      options,
    );
  }

  /**
   * Creates a developer API key.
   * The create request is retried only when it was not sent, so a retry never duplicates it.
   * @param options Optional label of the key, `signal` and `extraBodyParameters`.
   */
  createDeveloperKey(options?: CreateDeveloperKeyOptions): Promise<DeveloperKey> {
    return admin.createDeveloperKey(this.http, options);
  }

  /**
   * Lists the developer API keys of the organization.
   * @param options Optional `signal` to cancel the request, see {@link RequestOptions}.
   */
  listDeveloperKeys(options?: RequestOptions): Promise<DeveloperKey[]> {
    return admin.listDeveloperKeys(this.http, options);
  }

  /**
   * Deactivates a developer API key. This cannot be undone.
   * @param key The ID of the key, or a DeveloperKey.
   * @param options Optional `signal` and `extraBodyParameters`.
   */
  deactivateDeveloperKey(
    key: string | DeveloperKey,
    options?: DeactivateDeveloperKeyOptions,
  ): Promise<DeveloperKey> {
    return admin.deactivateDeveloperKey(this.http, key, options);
  }

  /**
   * Changes the label of a developer API key.
   * @param key The ID of the key, or a DeveloperKey.
   * @param label The new label.
   * @param options Optional `signal` and `extraBodyParameters`.
   */
  renameDeveloperKey(
    key: string | DeveloperKey,
    label: string,
    options?: RenameDeveloperKeyOptions,
  ): Promise<DeveloperKey> {
    return admin.renameDeveloperKey(this.http, key, label, options);
  }

  /**
   * Changes the usage limits of a developer API key; omitted limits keep their value.
   * @param key The ID of the key, or a DeveloperKey.
   * @param limits The limits to change, see {@link DeveloperKeyUsageLimitsUpdate}.
   * @param options Optional `signal` and `extraBodyParameters`.
   */
  setDeveloperKeyUsageLimits(
    key: string | DeveloperKey,
    limits: DeveloperKeyUsageLimitsUpdate,
    options?: SetDeveloperKeyUsageLimitsOptions,
  ): Promise<DeveloperKey> {
    return admin.setDeveloperKeyUsageLimits(this.http, key, limits, options);
  }
}
