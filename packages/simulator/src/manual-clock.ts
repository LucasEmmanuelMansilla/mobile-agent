import type { ClockPort } from '@baqueano/core';

type Sleeper = { until: number; resolve: () => void };

/** Lets the macrotask queue drain so `.then` callbacks of resolved sleeps run before returning. */
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

/** Virtual time for tests: nothing happens until `advance` is called. */
export class ManualClock implements ClockPort {
  private time: number;
  private sleepers: Sleeper[] = [];

  constructor(start = 0) {
    this.time = start;
  }

  now(): number {
    return this.time;
  }

  sleep(ms: number): Promise<void> {
    return new Promise((resolve) => this.sleepers.push({ until: this.time + ms, resolve }));
  }

  get pendingSleeps(): number {
    return this.sleepers.length;
  }

  /** Moves time forward and wakes every sleep whose deadline has passed, earliest first. */
  async advance(ms: number): Promise<void> {
    this.time += ms;
    const due = this.sleepers.filter((s) => s.until <= this.time).sort((a, b) => a.until - b.until);
    this.sleepers = this.sleepers.filter((s) => s.until > this.time);
    for (const sleeper of due) sleeper.resolve();
    await flush();
  }
}
