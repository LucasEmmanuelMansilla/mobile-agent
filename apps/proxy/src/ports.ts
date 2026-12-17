import type { LanguageTier } from '@baqueano/protocol';
import type { EmbeddingModel, LanguageModel, SpeechModel } from 'ai';

/** Milliseconds since the epoch. Injected so limits and expirations are testable. */
export interface Clock {
  now(): number;
}

/**
 * Minimal key-value port with Redis semantics (Upstash in production, memory in tests).
 * Only metadata goes here: hashed secrets, device ids and counters. Never prompt content.
 */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  /** Atomic increment; the TTL is applied only when the counter is created. */
  incrBy(key: string, by: number, ttlSeconds?: number): Promise<number>;
}

/** Resolves logical tiers to concrete models (AI Gateway ids in production, mocks in tests). */
export interface ModelProvider {
  language(tier: LanguageTier): LanguageModel;
  embedding(): EmbeddingModel;
  speech(): SpeechModel;
}
