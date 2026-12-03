import { ArgumentError } from '../core/errors.ts';

/**
 * Validates the texts and sets them as the `text` array of the body; returns whether a single
 * text, rather than an array, was given.
 */
export function setTexts(body: Record<string, unknown>, texts: string | string[]): boolean {
  const singular = !Array.isArray(texts);
  const textArray = singular ? [texts] : texts;
  for (const text of textArray) {
    if (text.length === 0) {
      throw new ArgumentError(
        'texts parameter must be a non-empty string or array of non-empty strings',
      );
    }
  }
  body.text = textArray;
  return singular;
}
