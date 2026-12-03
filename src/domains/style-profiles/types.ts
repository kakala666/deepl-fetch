import type { BaseRequestOptions } from '../../core/request-options.ts';
import type { GlossaryRef, StyleRuleRef, TranslationMemoryRef } from '../../shared/ids.ts';

/**
 * Options for createStyleProfile(). An option left undefined is not sent. An empty string or
 * empty array is sent as given.
 */
export interface CreateStyleProfileOptions extends BaseRequestOptions {
  /** Free-text description of the style profile. In an update, '' clears it. */
  description?: string;
  /** The industry the style profile is written for. In an update, '' clears it. */
  industry?: string;
  /**
   * Glossaries to link, as IDs or GlossaryInfo / MultilingualGlossaryInfo objects, highest
   * priority first. In an update, the array replaces the linked glossaries in full; [] unlinks
   * all of them. Elements are sent as given; the API rejects invalid IDs.
   */
  glossaryIds?: GlossaryRef[];
  /**
   * Style rule lists to link, as IDs or StyleRuleInfo objects. In an update, the array replaces
   * the linked style rule lists in full; [] unlinks all of them. Elements are sent as given;
   * the API rejects invalid IDs.
   */
  styleRuleIds?: StyleRuleRef[];
  /**
   * Translation memories to link, as IDs or TranslationMemoryInfo objects. In an update, the
   * array replaces the linked translation memories in full; [] unlinks all of them. Elements
   * are sent as given; the API rejects invalid IDs.
   */
  translationMemoryIds?: TranslationMemoryRef[];
  /** Whether the order of glossaryIds sets the priority of the glossaries. */
  glossaryPriorityOrderEnabled?: boolean;
}

/** Options for updateStyleProfile(). Options left undefined are not changed. */
export interface UpdateStyleProfileOptions extends CreateStyleProfileOptions {
  /** New name of the style profile. */
  name?: string;
}

export type { StyleProfile } from '../../shared/resources.ts';
