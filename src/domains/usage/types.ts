/**
 * Information about the API usage: how much has been translated in this billing period, and the
 * maximum allowable amount.
 *
 * Depending on the account type, some usage types will be omitted.
 * See the [API documentation](https://developers.deepl.com/docs/api-reference/usage) for more
 * information.
 */
export interface Usage {
  /** Usage details for characters, for example due to the translateText() function. */
  readonly character?: UsageDetail;
  /**
   * Usage details for characters translated with this API key, as opposed to `character`, which
   * covers the whole account. Only present for API Pro accounts.
   */
  readonly apiKeyCharacter?: UsageDetail;
  /** Usage details for speech-to-text, in minutes. Only present for API Pro accounts. */
  readonly speechToTextMinutes?: UsageDetail;
  /** Usage details for speech-to-speech, in minutes. Only present for API Pro accounts. */
  readonly speechToSpeechMinutes?: UsageDetail;
  /** Per-product usage in the current billing period. Only present for API Pro accounts. */
  readonly products?: UsageProduct[];
  /** Start of the current billing period. Only present for API Pro accounts. */
  readonly startTime?: Date;
  /** End of the current billing period. Only present for API Pro accounts. */
  readonly endTime?: Date;

  /**
   * Returns true if the account's character limit or this API key's character limit is reached;
   * the speech minutes have their own details. An absent detail counts as not reached.
   */
  anyCharacterLimitReached(): boolean;

  /** Converts the usage details to a human-readable string. */
  toString(): string;
}

/** Stores the count and limit for one usage type. */
export interface UsageDetail {
  /** The amount used of this usage type. */
  readonly count: number;
  /** The maximum allowable amount for this usage type. */
  readonly limit: number;

  /** Returns true if the amount used has already reached or passed the allowable amount. */
  limitReached(): boolean;
}

/** Usage of one product in the current billing period, part of the Usage object. */
export interface UsageProduct {
  /**
   * The product, for example 'translate', 'write', 'speechToText' or 'speechToSpeech';
   * undefined if the response does not contain it.
   */
  readonly productType?: string;
  /**
   * The unit the product is billed in, for example 'characters' or 'minutes'; undefined if the
   * response does not contain it.
   */
  readonly billingUnit?: string;
  /** Units used for this product by this API key; undefined if the response does not contain it. */
  readonly apiKeyUnitCount?: number;
  /**
   * Units used for this product by the whole account; undefined if the response does not
   * contain it.
   */
  readonly accountUnitCount?: number;
}
