import { mergeExtraBodyParameters } from '../../core/encoding.ts';
import type { HttpClient } from '../../core/http-client.ts';
import { parseResponse } from '../../core/json.ts';
import type {
  SourceLanguageCodeInput,
  TargetLanguageCodeInput,
} from '../../shared/language-codes.ts';
import { setTexts } from '../../shared/texts.ts';
import { buildTranslationBody } from '../../shared/translation.ts';
import { parseTextResults } from './parse.ts';
import { setTextOptions } from './request.ts';
import type { TextResult, TranslateTextOptions } from './types.ts';

export async function translateText<T extends string | string[]>(
  http: HttpClient,
  texts: T,
  sourceLang: SourceLanguageCodeInput | null,
  targetLang: TargetLanguageCodeInput,
  options?: TranslateTextOptions,
): Promise<T extends string ? TextResult : TextResult[]> {
  const body = buildTranslationBody(
    sourceLang,
    targetLang,
    options?.formality,
    options?.glossary,
    options?.glossaryIds,
  );
  // Always send show_billed_characters, remove when the API default is changed to true
  body.show_billed_characters = true;
  const singular = setTexts(body, texts);
  setTextOptions(body, options);

  const content = await http.request({
    method: 'POST',
    path: '/v2/translate',
    body: { json: mergeExtraBodyParameters(body, options?.extraBodyParameters) },
    signal: options?.signal,
  });
  const results = parseResponse(content, parseTextResults);
  return (singular ? results[0] : results) as T extends string ? TextResult : TextResult[];
}
