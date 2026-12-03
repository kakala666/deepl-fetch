import type { Usage, UsageDetail } from './types.ts';

interface UsageApiResponse {
  character_count?: unknown;
  character_limit?: unknown;
}

class UsageDetailImpl implements UsageDetail {
  constructor(
    readonly count: number,
    readonly limit: number,
  ) {}

  limitReached(): boolean {
    return this.count >= this.limit;
  }
}

class UsageImpl implements Usage {
  constructor(readonly character?: UsageDetail) {}

  anyCharacterLimitReached(): boolean {
    return this.character?.limitReached() === true;
  }

  toString(): string {
    const lines = ['Usage this billing period:'];
    if (this.character) {
      lines.push(`Characters: ${this.character.count} of ${this.character.limit}`);
    }
    return lines.join('\n');
  }
}

function parseUsageDetail(count: unknown, limit: unknown): UsageDetail | undefined {
  if (typeof count !== 'number' || typeof limit !== 'number') return undefined;
  return new UsageDetailImpl(count, limit);
}

export function parseUsage(obj: UsageApiResponse): Usage {
  return new UsageImpl(parseUsageDetail(obj.character_count, obj.character_limit));
}
