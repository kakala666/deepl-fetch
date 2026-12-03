/**
 * The source of time and randomness for retry backoff. Clients use the real clock; tests inject
 * a virtual one under the CLOCK key of the client options, so retries need not wait.
 */
export interface Clock {
  /** Milliseconds since the epoch, like Date.now(). */
  now(): number;
  /** Resolves after `ms` milliseconds; rejects with the signal's reason if it aborts first. */
  sleep(ms: number, signal?: AbortSignal): Promise<void>;
  /** A random number in [0, 1), like Math.random(). */
  random(): number;
}

/**
 * Options key for injecting a Clock. Deliberately not exported from the package: it is a seam
 * for this library's tests, not part of the public API.
 */
export const CLOCK: unique symbol = Symbol('deepl-fetch.clock');

/** Options that may carry an injected clock. */
export interface ClockOption {
  [CLOCK]?: Clock;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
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

export const realClock: Clock = {
  now: () => Date.now(),
  sleep,
  random: () => Math.random(),
};

/** The clock injected into the options, or the real clock. */
export function clockFrom(options: object): Clock {
  return (options as ClockOption)[CLOCK] ?? realClock;
}
