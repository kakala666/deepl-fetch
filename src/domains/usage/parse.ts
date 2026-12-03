import type { Usage, UsageDetail, UsageProduct } from './types.ts';

type UsageApiResponse = Record<string, unknown>;

type UsageDetailPrefix =
  | 'character'
  | 'api_key_character'
  | 'speech_to_text_minutes'
  | 'speech_to_speech_minutes';

class UsageDetailImpl implements UsageDetail {
  constructor(
    readonly count: number,
    readonly limit: number,
  ) {}

  limitReached(): boolean {
    return this.count >= this.limit;
  }
}

interface ProUsage {
  apiKeyCharacter?: UsageDetail;
  speechToTextMinutes?: UsageDetail;
  speechToSpeechMinutes?: UsageDetail;
  products?: UsageProduct[];
  startTime?: Date;
  endTime?: Date;
}

class UsageImpl implements Usage {
  readonly apiKeyCharacter?: UsageDetail;
  readonly speechToTextMinutes?: UsageDetail;
  readonly speechToSpeechMinutes?: UsageDetail;
  readonly products?: UsageProduct[];
  readonly startTime?: Date;
  readonly endTime?: Date;

  constructor(
    readonly character: UsageDetail | undefined,
    pro: ProUsage,
  ) {
    this.apiKeyCharacter = pro.apiKeyCharacter;
    this.speechToTextMinutes = pro.speechToTextMinutes;
    this.speechToSpeechMinutes = pro.speechToSpeechMinutes;
    this.products = pro.products;
    this.startTime = pro.startTime;
    this.endTime = pro.endTime;
  }

  anyCharacterLimitReached(): boolean {
    return this.character?.limitReached() === true || this.apiKeyCharacter?.limitReached() === true;
  }

  toString(): string {
    const lines = ['Usage this billing period:'];
    if (this.character) {
      lines.push(`Characters: ${this.character.count} of ${this.character.limit}`);
    }
    return lines.join('\n');
  }
}

const optionalString = (value: unknown) => (typeof value === 'string' ? value : undefined);
const optionalNumber = (value: unknown) => (typeof value === 'number' ? value : undefined);

function parseUsageDetail(obj: UsageApiResponse, prefix: UsageDetailPrefix) {
  const count = obj[`${prefix}_count`];
  const limit = obj[`${prefix}_limit`];
  if (typeof count !== 'number' || typeof limit !== 'number') return undefined;
  return new UsageDetailImpl(count, limit);
}

function parseOptionalDate(value: unknown): Date | undefined {
  if (typeof value !== 'string') return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function parseUsageProducts(products: unknown): UsageProduct[] | undefined {
  if (!Array.isArray(products)) return undefined;
  return products.map((product: unknown) => {
    const p = (typeof product === 'object' && product !== null ? product : {}) as Record<
      string,
      unknown
    >;
    return {
      productType: optionalString(p.product_type),
      billingUnit: optionalString(p.billing_unit),
      apiKeyUnitCount: optionalNumber(p.api_key_unit_count),
      accountUnitCount: optionalNumber(p.account_unit_count),
    };
  });
}

export function parseUsage(body: unknown): Usage {
  const obj = body as UsageApiResponse;
  return new UsageImpl(parseUsageDetail(obj, 'character'), {
    apiKeyCharacter: parseUsageDetail(obj, 'api_key_character'),
    speechToTextMinutes: parseUsageDetail(obj, 'speech_to_text_minutes'),
    speechToSpeechMinutes: parseUsageDetail(obj, 'speech_to_speech_minutes'),
    products: parseUsageProducts(obj.products),
    startTime: parseOptionalDate(obj.start_time),
    endTime: parseOptionalDate(obj.end_time),
  });
}
