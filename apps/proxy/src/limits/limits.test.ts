import { describe, expect, it } from 'vitest';

import { MemoryStore } from '../store/memory-store';
import { fixedClock } from '../testing';
import { consumeRateLimit, dailyQuota, recordUsage } from './limits';

const NOON = Date.UTC(2026, 11, 15, 12, 0, 30);

describe('consumeRateLimit', () => {
  it('allows up to the limit per minute window and reports when to retry', async () => {
    const store = new MemoryStore(fixedClock(NOON));
    const results = [];
    for (let i = 0; i < 3; i++) results.push(await consumeRateLimit(store, 'rl:dev', NOON, 2));

    expect(results.map((r) => r.allowed)).toEqual([true, true, false]);
    expect(results[2]?.retryAfterSeconds).toBe(30);
  });

  it('starts a fresh window every minute', async () => {
    const clock = fixedClock(NOON);
    const store = new MemoryStore(clock);
    await consumeRateLimit(store, 'rl:dev', NOON, 1);
    expect((await consumeRateLimit(store, 'rl:dev', NOON, 1)).allowed).toBe(false);
    expect((await consumeRateLimit(store, 'rl:dev', NOON + 30_000, 1)).allowed).toBe(true);
  });
});

describe('daily quota', () => {
  it('starts empty and resets at the next UTC midnight', async () => {
    const store = new MemoryStore(fixedClock(NOON));
    expect(await dailyQuota(store, 'dev', NOON, 1000)).toEqual({
      day: '2026-12-15',
      usedTokens: 0,
      limitTokens: 1000,
      remainingTokens: 1000,
      resetsAt: '2026-12-16T00:00:00.000Z',
    });
  });

  it('accumulates recorded usage per device and day', async () => {
    const store = new MemoryStore(fixedClock(NOON));
    await recordUsage(store, 'dev', NOON, 400);
    await recordUsage(store, 'dev', NOON, 700);
    await recordUsage(store, 'other', NOON, 50);

    const quota = await dailyQuota(store, 'dev', NOON, 1000);
    expect(quota.usedTokens).toBe(1100);
    expect(quota.remainingTokens).toBe(0);

    const tomorrow = NOON + 24 * 3600 * 1000;
    expect((await dailyQuota(store, 'dev', tomorrow, 1000)).usedTokens).toBe(0);
  });

  it('ignores empty usage', async () => {
    const store = new MemoryStore(fixedClock(NOON));
    await recordUsage(store, 'dev', NOON, 0);
    expect([...store.entries()]).toHaveLength(0);
  });
});
