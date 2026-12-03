/**
 * Information about a style profile: a named set of linked glossaries, style rule lists and
 * translation memories.
 */
export interface StyleProfile {
  /** Unique ID assigned to the style profile. */
  readonly styleProfileId: string;
  /** User-defined name of the style profile. */
  readonly name: string;
  /** Free-text description; undefined if the style profile has none. */
  readonly description?: string;
  /** The industry the style profile is written for; undefined if the style profile has none. */
  readonly industry?: string;
  /** IDs of the linked glossaries, highest priority first. */
  readonly glossaryIds: string[];
  /** IDs of the linked style rule lists. */
  readonly styleRuleIds: string[];
  /** IDs of the linked translation memories. */
  readonly translationMemoryIds: string[];
  /** Whether the order of glossaryIds sets the priority of the glossaries. */
  readonly glossaryPriorityOrderEnabled: boolean;
  /** Time when the style profile was created. */
  readonly creationTime: Date;
  /** Time when the style profile was last updated. */
  readonly updatedTime: Date;
}
