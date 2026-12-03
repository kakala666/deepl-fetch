import type { CustomInstruction, StyleRuleInfo } from './types.ts';

interface CustomInstructionApiResponse {
  id: string;
  label: string;
  prompt: string;
  source_language?: string;
}

interface StyleRuleInfoApiResponse {
  style_id: string;
  name: string;
  creation_time: string;
  updated_time: string;
  language: string;
  version: number;
  configured_rules?: Record<string, Record<string, string>>;
  custom_instructions?: CustomInstructionApiResponse[];
}

function toCustomInstruction(obj: CustomInstructionApiResponse): CustomInstruction {
  return {
    id: obj.id,
    label: obj.label,
    prompt: obj.prompt,
    sourceLanguage: obj.source_language,
  };
}

function toStyleRuleInfo(obj: StyleRuleInfoApiResponse): StyleRuleInfo {
  return {
    styleId: obj.style_id,
    name: obj.name,
    creationTime: new Date(obj.creation_time),
    updatedTime: new Date(obj.updated_time),
    language: obj.language,
    version: obj.version,
    configuredRules: obj.configured_rules,
    customInstructions: obj.custom_instructions?.map(toCustomInstruction),
  };
}

export function parseCustomInstruction(body: unknown): CustomInstruction {
  return toCustomInstruction(body as CustomInstructionApiResponse);
}

export function parseStyleRuleInfo(body: unknown): StyleRuleInfo {
  return toStyleRuleInfo(body as StyleRuleInfoApiResponse);
}

export function parseStyleRuleInfoList(body: unknown): StyleRuleInfo[] {
  return (body as { style_rules: StyleRuleInfoApiResponse[] }).style_rules.map(toStyleRuleInfo);
}
