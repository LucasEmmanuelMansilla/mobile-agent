import { randomUUID } from 'node:crypto';

import { Redis } from '@upstash/redis';
import { afterAll, describe, expect, it } from 'vitest';

import { UpstashStore } from './upstash-store';

/**
 * Integration test against the real Upstash database. Runs only when its credentials are in the
 * environment (e.g. `vercel env pull`), so CI skips it.
 */
const configured = Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);

describe.runIf(configured)('UpstashStore (integration)', () => {
  const redis = configured ? Redis.fromEnv({ automaticDeserialization: false }) : undefined;
  const store = redis ? new UpstashStore(redis) : undefined;
  const prefix = `test:${randomUUID()}`;
  const used: string[] = [];
  const key = (name: string) => {
    const k = `${prefix}:${name}`;
    used.push(k);
    return k;
  };

  afterAll(async () => {
    if (redis && used.length > 0) await redis.del(...used);
  });

  it('reads missing keys as null and JSON values as plain strings', async () => {
    const k = key('json');
    expect(await store?.get(k)).toBeNull();
    await store?.set(k, '{"maxUses":1}');
    expect(await store?.get(k)).toBe('{"maxUses":1}');
  });

  it('sets a TTL when asked to', async () => {
    const k = key('ttl');
    await store?.set(k, 'v', 60);
    const ttl = await redis?.ttl(k);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(60);
  });

  it('increments atomically and only sets the TTL when the counter is created', async () => {
    const k = key('counter');
    expect(await store?.incrBy(k, 5, 120)).toBe(5);
    await redis?.expire(k, 30);
    expect(await store?.incrBy(k, 2, 120)).toBe(7);
    expect(await redis?.ttl(k)).toBeLessThanOrEqual(30);
  });

  it('keeps counters without TTL', async () => {
    const k = key('forever');
    await store?.incrBy(k, 1);
    expect(await redis?.ttl(k)).toBe(-1);
    expect(await store?.get(k)).toBe('1');
  });
});
