import type { Clock } from './clock.ts';

const BACKOFF_INITIAL_MS = 1000;
const BACKOFF_MAX_MS = 120_000;
const BACKOFF_JITTER = 0.23;
const BACKOFF_MULTIPLIER = 1.6;

/**
 * Exponential backoff with jitter between retries. Each attempt has a deadline; the time left
 * until it doubles as the attempt's timeout when that is longer than the minimum timeout.
 */
export class BackoffTimer {
  private retries = 0;
  private backoff = BACKOFF_INITIAL_MS;
  private deadline: number;

  constructor(private readonly clock: Clock) {
    this.deadline = clock.now() + BACKOFF_INITIAL_MS;
  }

  get numRetries(): number {
    return this.retries;
  }

  timeUntilDeadline(): number {
    return Math.max(this.deadline - this.clock.now(), 0);
  }

  /** Waits until the current deadline, then moves to the next attempt's deadline. */
  async sleepUntilDeadline(signal?: AbortSignal): Promise<void> {
    await this.clock.sleep(this.timeUntilDeadline(), signal);
    this.backoff = Math.min(this.backoff * BACKOFF_MULTIPLIER, BACKOFF_MAX_MS);
    // Jitter as a proportion of the backoff: 0.1 multiplies it by a random value in [0.9, 1.1].
    const jitter = 1 + BACKOFF_JITTER * (2 * this.clock.random() - 1);
    this.deadline = this.clock.now() + this.backoff * jitter;
    this.retries++;
  }
}
