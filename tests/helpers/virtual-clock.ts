import type { Clock } from '../../src/core/clock.ts';

/**
 * A clock whose time moves only when the code under test sleeps: `sleep` resolves at once and
 * advances `now` by the requested time. Every sleep is recorded, so tests can check backoff
 * delays without waiting for them. `random` is fixed, which removes the jitter unless a test
 * sets it.
 */
export interface VirtualClock extends Clock {
  sleeps: number[];
  randomValue: number;
}

export function virtualClock(start = 1_000_000): VirtualClock {
  let now = start;
  const clock: VirtualClock = {
    sleeps: [],
    randomValue: 0.5,
    now: () => now,
    random: () => clock.randomValue,
    async sleep(ms, signal) {
      signal?.throwIfAborted();
      clock.sleeps.push(ms);
      now += ms;
    },
  };
  return clock;
}
