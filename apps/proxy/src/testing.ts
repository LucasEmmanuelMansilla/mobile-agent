import type { Clock } from './ports';

export interface ManualClock extends Clock {
  advance(ms: number): void;
}

/** A clock that only moves when the test says so. */
export function fixedClock(start: number): ManualClock {
  let now = start;
  return {
    now: () => now,
    advance: (ms) => {
      now += ms;
    },
  };
}
