import type { StyleId } from '../../shared/ids.ts';

/** Custom instruction for a style rule. */
export interface CustomInstruction {
  /** Unique ID of the custom instruction. */
  readonly id: string;
  /** Label for the custom instruction. */
  readonly label: string;
  /** Prompt text for the custom instruction. */
  readonly prompt: string;
  /** Optional source language code for the custom instruction. */
  readonly sourceLanguage?: string;
}

/** Information about a style rule list. */
export interface StyleRuleInfo {
  /** Unique ID assigned to the style rule list. */
  readonly styleId: StyleId;
  /** User-defined name assigned to the style rule list. */
  readonly name: string;
  /** Time when the style rule list was created. */
  readonly creationTime: Date;
  /** Time when the style rule list was last updated. */
  readonly updatedTime: Date;
  /** Language code for the style rule list. */
  readonly language: string;
  /** Version number of the style rule list. */
  readonly version: number;
  /**
   * The predefined rules that have been enabled, as returned by the API: a map from category
   * (e.g. `dates_and_times`) to a map from rule to its setting, both with the API's
   * snake_case names.
   */
  readonly configuredRules?: Record<string, Record<string, string>>;
  /** Optional list of custom instructions. */
  readonly customInstructions?: CustomInstruction[];
}
