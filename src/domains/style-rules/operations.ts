import { mergeExtraBodyParameters } from '../../core/encoding.ts';
import { ArgumentError } from '../../core/errors.ts';
import type { HttpClient } from '../../core/http-client.ts';
import { parseResponse } from '../../core/json.ts';
import type { BaseRequestOptions, RequestOptions } from '../../core/request-options.ts';
import type { StyleRuleRef } from '../../shared/ids.ts';
import { checkLanguageCode } from '../../shared/language.ts';
import { parseCustomInstruction, parseStyleRuleInfo, parseStyleRuleInfoList } from './parse.ts';
import type {
  CreateStyleRuleCustomInstructionOptions,
  CreateStyleRuleOptions,
  CustomInstruction,
  CustomInstructionRequestBody,
  StyleRuleInfo,
  UpdateStyleRuleConfiguredRulesOptions,
  UpdateStyleRuleCustomInstructionOptions,
  UpdateStyleRuleNameOptions,
} from './types.ts';

export type CustomInstructionRef = string | { readonly id: string };

function requireNonEmpty(value: string | undefined, name: string): void {
  if (!value) throw new ArgumentError(`Parameter "${name}" must not be empty`);
}

/** The encoded path of a style rule list; throws ArgumentError if its ID is missing. */
function styleRulePath(styleRule: StyleRuleRef): string {
  const styleId = typeof styleRule === 'string' ? styleRule : styleRule?.styleId;
  requireNonEmpty(styleId, 'styleRule');
  return `/v3/style_rules/${encodeURIComponent(styleId as string)}`;
}

function instructionPath(styleRule: StyleRuleRef, instruction: CustomInstructionRef): string {
  const rulePath = styleRulePath(styleRule);
  const id = typeof instruction === 'string' ? instruction : instruction?.id;
  requireNonEmpty(id, 'instructionId');
  return `${rulePath}/custom_instructions/${encodeURIComponent(id as string)}`;
}

function instructionBody(
  label: string,
  prompt: string,
  sourceLanguage: string | null | undefined,
): CustomInstructionRequestBody {
  requireNonEmpty(label, 'label');
  requireNonEmpty(prompt, 'prompt');
  const body: CustomInstructionRequestBody = { label, prompt };
  if (sourceLanguage !== undefined && sourceLanguage !== null) {
    body.source_language = checkLanguageCode(sourceLanguage, 'sourceLanguage');
  }
  return body;
}

function json(body: object, options: BaseRequestOptions | undefined) {
  return {
    json: mergeExtraBodyParameters(body as Record<string, unknown>, options?.extraBodyParameters),
  };
}

export async function getAllStyleRules(
  http: HttpClient,
  page?: number,
  pageSize?: number,
  detailed?: boolean,
  options?: RequestOptions,
): Promise<StyleRuleInfo[]> {
  const query = new URLSearchParams();
  if (page !== undefined) query.append('page', String(page));
  if (pageSize !== undefined) query.append('page_size', String(pageSize));
  if (detailed !== undefined) query.append('detailed', String(detailed).toLowerCase());
  const content = await http.request({
    method: 'GET',
    path: '/v3/style_rules',
    query,
    signal: options?.signal,
  });
  return parseResponse(content, parseStyleRuleInfoList);
}

export async function createStyleRule(
  http: HttpClient,
  name: string,
  language: string,
  configuredRules?: Record<string, Record<string, string>>,
  customInstructions?: CustomInstructionRequestBody[],
  options?: CreateStyleRuleOptions,
): Promise<StyleRuleInfo> {
  requireNonEmpty(name, 'name');
  requireNonEmpty(language, 'language');
  for (const instruction of customInstructions ?? []) {
    if (instruction.source_language !== undefined && instruction.source_language !== null) {
      checkLanguageCode(instruction.source_language, 'source_language');
    }
  }
  const body: Record<string, unknown> = { name, language };
  if (configuredRules !== undefined) body.configured_rules = configuredRules;
  if (customInstructions !== undefined) body.custom_instructions = customInstructions;
  const content = await http.request({
    method: 'POST',
    path: '/v3/style_rules',
    body: json(body, options),
    createsResource: true,
    signal: options?.signal,
  });
  return parseResponse(content, parseStyleRuleInfo);
}

export async function getStyleRule(
  http: HttpClient,
  styleRule: StyleRuleRef,
  options?: RequestOptions,
): Promise<StyleRuleInfo> {
  const content = await http.request({
    method: 'GET',
    path: styleRulePath(styleRule),
    signal: options?.signal,
  });
  return parseResponse(content, parseStyleRuleInfo);
}

export async function updateStyleRuleName(
  http: HttpClient,
  styleRule: StyleRuleRef,
  name: string,
  options?: UpdateStyleRuleNameOptions,
): Promise<StyleRuleInfo> {
  const path = styleRulePath(styleRule);
  requireNonEmpty(name, 'name');
  const content = await http.request({
    method: 'PATCH',
    path,
    body: json({ name }, options),
    signal: options?.signal,
  });
  return parseResponse(content, parseStyleRuleInfo);
}

export async function deleteStyleRule(
  http: HttpClient,
  styleRule: StyleRuleRef,
  options?: RequestOptions,
): Promise<void> {
  await http.request({
    method: 'DELETE',
    path: styleRulePath(styleRule),
    signal: options?.signal,
  });
}

export async function updateStyleRuleConfiguredRules(
  http: HttpClient,
  styleRule: StyleRuleRef,
  configuredRules: Record<string, Record<string, string>>,
  options?: UpdateStyleRuleConfiguredRulesOptions,
): Promise<StyleRuleInfo> {
  const content = await http.request({
    method: 'PUT',
    path: `${styleRulePath(styleRule)}/configured_rules`,
    body: json(configuredRules, options),
    signal: options?.signal,
  });
  return parseResponse(content, parseStyleRuleInfo);
}

export async function createStyleRuleCustomInstruction(
  http: HttpClient,
  styleRule: StyleRuleRef,
  label: string,
  prompt: string,
  sourceLanguage?: string,
  options?: CreateStyleRuleCustomInstructionOptions,
): Promise<CustomInstruction> {
  const path = `${styleRulePath(styleRule)}/custom_instructions`;
  const body = instructionBody(label, prompt, sourceLanguage);
  const content = await http.request({
    method: 'POST',
    path,
    body: json(body, options),
    createsResource: true,
    signal: options?.signal,
  });
  return parseResponse(content, parseCustomInstruction);
}

export async function getStyleRuleCustomInstruction(
  http: HttpClient,
  styleRule: StyleRuleRef,
  instruction: CustomInstructionRef,
  options?: RequestOptions,
): Promise<CustomInstruction> {
  const content = await http.request({
    method: 'GET',
    path: instructionPath(styleRule, instruction),
    signal: options?.signal,
  });
  return parseResponse(content, parseCustomInstruction);
}

export async function updateStyleRuleCustomInstruction(
  http: HttpClient,
  styleRule: StyleRuleRef,
  instruction: CustomInstructionRef,
  label: string,
  prompt: string,
  sourceLanguage?: string,
  options?: UpdateStyleRuleCustomInstructionOptions,
): Promise<CustomInstruction> {
  const path = instructionPath(styleRule, instruction);
  const body = instructionBody(label, prompt, sourceLanguage);
  const content = await http.request({
    method: 'PUT',
    path,
    body: json(body, options),
    signal: options?.signal,
  });
  return parseResponse(content, parseCustomInstruction);
}

export async function deleteStyleRuleCustomInstruction(
  http: HttpClient,
  styleRule: StyleRuleRef,
  instruction: CustomInstructionRef,
  options?: RequestOptions,
): Promise<void> {
  await http.request({
    method: 'DELETE',
    path: instructionPath(styleRule, instruction),
    signal: options?.signal,
  });
}
