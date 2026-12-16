import { describe, expect, it } from 'vitest';

import { fixedClock } from '../testing';
import { MemoryStore } from './memory-store';

describe('MemoryStore', () => {
  it('stores and reads values', async () => {
    const store = new MemoryStore(fixedClock(0));
    expect(await store.get('k')).toBeNull();
    await store.set('k', 'v');
    expect(await store.get('k')).toBe('v');
  });

  it('expires values after their TTL', async () => {
    const clock = fixedClock(0);
    const store = new MemoryStore(clock);
    await store.set('k', 'v', 10);
    clock.advance(9_999);
    expect(await store.get('k')).toBe('v');
    clock.advance(1);
    expect(await store.get('k')).toBeNull();
  });

  it('increments counters and sets the TTL only when the counter is created', async () => {
    const clock = fixedClock(0);
    const store = new MemoryStore(clock);
    expect(await store.incrBy('c', 5, 60)).toBe(5);
    clock.advance(30_000);
    expect(await store.incrBy('c', 2, 60)).toBe(7);
    clock.advance(30_000);
    expect(await store.incrBy('c', 1, 60)).toBe(1);
  });

  it('keeps counters without TTL forever and reads them as strings', async () => {
    const clock = fixedClock(0);
    const store = new MemoryStore(clock);
    await store.incrBy('c', 3);
    clock.advance(1e12);
    expect(await store.get('c')).toBe('3');
  });
});
