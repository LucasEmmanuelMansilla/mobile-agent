import type { Redis } from '@upstash/redis';

import type { KeyValueStore } from '../ports';

/**
 * KeyValueStore over Upstash Redis (REST). Create the client with
 * `automaticDeserialization: false` so values round-trip as the strings we stored.
 */
export class UpstashStore implements KeyValueStore {
  readonly #redis: Redis;

  constructor(redis: Redis) {
    this.#redis = redis;
  }

  async get(key: string): Promise<string | null> {
    const value = await this.#redis.get<string | number>(key);
    return value === null ? null : String(value);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds === undefined) await this.#redis.set(key, value);
    else await this.#redis.set(key, value, { ex: ttlSeconds });
  }

  async incrBy(key: string, by: number, ttlSeconds?: number): Promise<number> {
    if (ttlSeconds === undefined) return this.#redis.incrby(key, by);
    // One round trip, atomic: EXPIRE NX only applies the TTL to a freshly created counter.
    const [count] = await this.#redis.multi().incrby(key, by).expire(key, ttlSeconds, 'NX').exec();
    return count;
  }
}
