// The public API. Each domain's types.ts holds only public types, so it is exported whole.

export { DeepLAdminClient, type DeepLAdminClientOptions } from './clients/admin-client.ts';
export { DeepLClient } from './clients/deepl-client.ts';
export type { BinaryInput } from './core/binary.ts';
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
export type { Logger } from './core/logger.ts';
export {
  type DeepLClientOptions,
  type HttpClientOptions,
  isFreeAccountAuthKey,
} from './core/options.ts';
export type { AppInfo } from './core/platform.ts';
export type { ProxyConfig } from './core/proxy.ts';
export type * from './core/request-options.ts';
export type * from './domains/admin/types.ts';
export { DocumentTranslationError } from './domains/document/errors.ts';
export type * from './domains/document/types.ts';
export type * from './domains/glossary/types.ts';
export type * from './domains/languages/types.ts';
export type * from './domains/multilingual-glossary/types.ts';
export type * from './domains/spoken-terms/types.ts';
export type * from './domains/style-profiles/types.ts';
export type * from './domains/style-rules/types.ts';
export type * from './domains/translate/types.ts';
export { TranslationMemoryJobError } from './domains/translation-memory/errors.ts';
export type * from './domains/translation-memory/types.ts';
export type * from './domains/usage/types.ts';
export { WritingStyle, WritingTone } from './domains/write/styles.ts';
export type * from './domains/write/types.ts';
export { GlossaryEntries } from './shared/glossary-entries.ts';
export type { GlossaryId, StyleId, TranslationMemoryId } from './shared/ids.ts';
export type * from './shared/language-codes.ts';
export type {
  Formality,
  ModelType,
  SentenceSplittingMode,
  TagHandlingMode,
  TagHandlingVersion,
  TagList,
} from './shared/translation.ts';
