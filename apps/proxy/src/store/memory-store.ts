import type { Clock, KeyValueStore } from '../ports';

interface Entry {
  value: string;
  expiresAt: number | null;
}

/** In-memory KeyValueStore for tests and local development. Not shared between instances. */
export class MemoryStore implements KeyValueStore {
  readonly #data = new Map<string, Entry>();
  readonly #clock: Clock;

  constructor(clock: Clock) {
    this.#clock = clock;
  }

  get(key: string): Promise<string | null> {
    return Promise.resolve(this.#live(key)?.value ?? null);
  }

  set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    this.#data.set(key, { value, expiresAt: this.#expiry(ttlSeconds) });
    return Promise.resolve();
  }

  incrBy(key: string, by: number, ttlSeconds?: number): Promise<number> {
    const current = this.#live(key);
    const next = (current ? Number(current.value) : 0) + by;
    this.#data.set(key, {
      value: String(next),
      expiresAt: current ? current.expiresAt : this.#expiry(ttlSeconds),
    });
    return Promise.resolve(next);
  }

  /** Live entries, for assertions about what is (not) stored. */
  *entries(): IterableIterator<[string, string]> {
    for (const key of [...this.#data.keys()]) {
      const entry = this.#live(key);
      if (entry) yield [key, entry.value];
    }
  }

  #live(key: string): Entry | undefined {
    const entry = this.#data.get(key);
    if (entry?.expiresAt != null && entry.expiresAt <= this.#clock.now()) {
      this.#data.delete(key);
      return undefined;
    }
    return entry;
  }

  #expiry(ttlSeconds: number | undefined): number | null {
    return ttlSeconds === undefined ? null : this.#clock.now() + ttlSeconds * 1000;
  }
}
