import { ArgumentError } from '../../core/errors.ts';
import { setStyleAndTranslationMemoryOptions, type TagList } from '../../shared/translation.ts';
import type { TranslateTextOptions } from './types.ts';

/** Converts a TagList to an array of tags; a string may hold several comma-separated tags. */
function toTagArray(tagList: TagList): string[] {
  const tags = typeof tagList === 'string' ? [tagList] : tagList;
  return tags.flatMap((tag) => tag.split(',')).map((tag) => tag.trim());
}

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

/**
 * Validates and sets the text translation options in the body. Formality and glossaries are
 * set by buildTranslationBody, as they are shared with document translation.
 */
export function setTextOptions(body: Record<string, unknown>, options?: TranslateTextOptions) {
  if (!options) return;
  if (options.splitSentences !== undefined) {
    const splitSentences = options.splitSentences.toLowerCase();
    body.split_sentences = splitSentences === 'off' ? '0' : splitSentences;
  }
  if (options.preserveFormatting !== undefined) {
    body.preserve_formatting = Boolean(options.preserveFormatting);
  }
  if (options.tagHandling !== undefined) {
    body.tag_handling = options.tagHandling;
  }
  if (options.tagHandlingVersion !== undefined) {
    body.tag_handling_version = options.tagHandlingVersion;
  }
  if (options.outlineDetection !== undefined) {
    body.outline_detection = Boolean(options.outlineDetection);
  }
  if (options.context !== undefined) {
    body.context = options.context;
  }
  if (options.modelType !== undefined) {
    body.model_type = options.modelType;
  }
  if (options.nonSplittingTags !== undefined) {
    body.non_splitting_tags = toTagArray(options.nonSplittingTags);
  }
  if (options.splittingTags !== undefined) {
    body.splitting_tags = toTagArray(options.splittingTags);
  }
  if (options.ignoreTags !== undefined) {
    body.ignore_tags = toTagArray(options.ignoreTags);
  }
  setStyleAndTranslationMemoryOptions(body, options);
  if (options.customInstructions !== undefined && options.customInstructions.length > 0) {
    body.custom_instructions = [...options.customInstructions];
  }
}
