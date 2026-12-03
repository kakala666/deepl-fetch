import type { BaseRequestOptions } from '../../core/request-options.ts';

/** A custom instruction as sent when creating a style rule list. */
export type CustomInstructionRequestBody = {
  label: string;
  prompt: string;
  source_language?: string;
};

/** Options for {@link DeepLClient.createStyleRule}. */
export type CreateStyleRuleOptions = BaseRequestOptions;

/** Options for {@link DeepLClient.updateStyleRuleName}. */
export type UpdateStyleRuleNameOptions = BaseRequestOptions;

/** Options for {@link DeepLClient.updateStyleRuleConfiguredRules}. */
export type UpdateStyleRuleConfiguredRulesOptions = BaseRequestOptions;

/** Options for {@link DeepLClient.createStyleRuleCustomInstruction}. */
export type CreateStyleRuleCustomInstructionOptions = BaseRequestOptions;

/** Options for {@link DeepLClient.updateStyleRuleCustomInstruction}. */
export type UpdateStyleRuleCustomInstructionOptions = BaseRequestOptions;

export type { CustomInstruction, StyleRuleInfo } from '../../shared/resources.ts';
