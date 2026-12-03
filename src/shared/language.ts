import { ArgumentError } from '../core/errors.ts';
import type { LanguageCode, NonRegionalLanguageCode } from './language-codes.ts';

/**
 * Changes the upper- and lower-casing of the given language code to match ISO 639-1 with an
 * optional regional code from ISO 3166-1. For example, input 'EN-us' returns 'en-US'.
 */
export function standardizeLanguageCode(langCode: string): LanguageCode {
  if (langCode.length === 0) {
    throw new ArgumentError('langCode must be a non-empty string');
  }
  const [lang = '', region] = langCode.split('-', 2);
  return (
    region === undefined ? lang.toLowerCase() : `${lang.toLowerCase()}-${region.toUpperCase()}`
  ) as LanguageCode;
}

/**
 * Removes the regional variant from a language, for example inputs 'en' and 'en-US' both return
 * 'en'.
 */
export function nonRegionalLanguageCode(langCode: string): NonRegionalLanguageCode {
  if (langCode.length === 0) {
    throw new ArgumentError('langCode must be a non-empty string');
  }
  return (langCode.split('-', 2)[0] ?? '').toLowerCase() as NonRegionalLanguageCode;
}

/** Checks a language code that is sent as given, and returns it. Throws for an empty string. */
export function checkLanguageCode(langCode: string, name: string): string {
  if (langCode.length === 0) {
    throw new ArgumentError(`Parameter "${name}" must be a non-empty string`);
  }
  return langCode;
}
