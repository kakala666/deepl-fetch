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
  private deadline = Date.now() + BACKOFF_INITIAL_MS;

  get numRetries(): number {
    return this.retries;
  }

  timeUntilDeadline(): number {
    return Math.max(this.deadline - Date.now(), 0);
  }

  /** Waits until the current deadline, then moves to the next attempt's deadline. */
  async sleepUntilDeadline(signal?: AbortSignal): Promise<void> {
    await sleep(this.timeUntilDeadline(), signal);
    this.backoff = Math.min(this.backoff * BACKOFF_MULTIPLIER, BACKOFF_MAX_MS);
    // Jitter as a proportion of the backoff: 0.1 multiplies it by a random value in [0.9, 1.1].
    this.deadline = Date.now() + this.backoff * (1 + BACKOFF_JITTER * (2 * Math.random() - 1));
    this.retries++;
  }
}

/** Resolves after `ms` milliseconds; rejects with the signal's reason if it aborts first. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
