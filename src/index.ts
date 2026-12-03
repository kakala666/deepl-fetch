export { DeepLClient } from './clients/deepl-client.ts';
export {
  ArgumentError,
  AuthorizationError,
  ConnectionError,
  DeepLError,
  DocumentNotReadyError,
  NotFoundError,
  QuotaExceededError,
  TooManyRequestsError,
} from './core/errors.ts';
export {
  type DeepLClientOptions,
  type HttpClientOptions,
  isFreeAccountAuthKey,
} from './core/options.ts';
export type { AppInfo } from './core/platform.ts';
export type { RequestOptions } from './core/request-options.ts';
export type {
  GetLanguagesForResourceOptions,
  GlossaryLanguagePair,
  Language,
  LanguageFeature,
  LanguageInclude,
  LanguageResource,
  LanguageResourceName,
  LanguageSupport,
  ResourceFeature,
} from './domains/languages/types.ts';
export type { Usage, UsageDetail, UsageProduct } from './domains/usage/types.ts';
export type * from './shared/language-codes.ts';
