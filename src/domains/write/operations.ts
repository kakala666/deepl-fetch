import { mergeExtraBodyParameters } from '../../core/encoding.ts';
import { ArgumentError } from '../../core/errors.ts';
import type { HttpClient } from '../../core/http-client.ts';
import { parseResponse } from '../../core/json.ts';
import type { BaseRequestOptions } from '../../core/request-options.ts';
import { setTexts } from '../../shared/texts.ts';
import { checkResultCount, parseWriteResults } from './parse.ts';
import type { CorrectTextOptions, RephraseTextOptions, WriteResult } from './types.ts';

type WriteResults<T> = T extends string ? WriteResult : WriteResult[];

async function improve<T extends string | string[]>(
  http: HttpClient,
  path: string,
  texts: T,
  body: Record<string, unknown>,
  options: BaseRequestOptions | undefined,
): Promise<WriteResults<T>> {
  const singular = setTexts(body, texts);
  const content = await http.request({
    method: 'POST',
    path,
    body: { json: mergeExtraBodyParameters(body, options?.extraBodyParameters) },
    signal: options?.signal,
  });
  const results = parseResponse(content, parseWriteResults);
  checkResultCount(results, singular ? 1 : texts.length);
  return (singular ? results[0] : results) as WriteResults<T>;
}

function targetLangBody(targetLang: string | null | undefined): Record<string, unknown> {
  if (targetLang === '') {
    throw new ArgumentError(
      'targetLang must not be empty; pass null to keep the language of the input text',
    );
  }
  return targetLang ? { target_lang: targetLang } : {};
}

export async function rephraseText<T extends string | string[]>(
  http: HttpClient,
  texts: T,
  targetLang?: string | null,
  options?: RephraseTextOptions,
): Promise<WriteResults<T>> {
  const body = targetLangBody(targetLang);
  if (options?.writingStyle) body.writing_style = options.writingStyle;
  if (options?.tone) body.tone = options.tone;
  return improve(http, '/v2/write/rephrase', texts, body, options);
}

export async function correctText<T extends string | string[]>(
  http: HttpClient,
  texts: T,
  targetLang?: string | null,
  options?: CorrectTextOptions,
): Promise<WriteResults<T>> {
  return improve(http, '/v2/write/correct', texts, targetLangBody(targetLang), options);
}
