import type { QuotaResponse } from '@baqueano/protocol';

import type { KeyValueStore } from '../ports';

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/** Fixed one-minute window counter. `subject` identifies who is limited (device or IP). */
export async function consumeRateLimit(
  store: KeyValueStore,
  subject: string,
  now: number,
  perMinute: number,
): Promise<RateLimitResult> {
  const window = Math.floor(now / MINUTE_MS);
  const count = await store.incrBy(`${subject}:${window}`, 1, 120);
  const retryAfterSeconds = Math.ceil(((window + 1) * MINUTE_MS - now) / 1000);
  return { allowed: count <= perMinute, retryAfterSeconds };
}

function utcDay(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

const quotaKey = (deviceId: string, now: number) => `quota:${deviceId}:${utcDay(now)}`;

export async function dailyQuota(
  store: KeyValueStore,
  deviceId: string,
  now: number,
  limitTokens: number,
): Promise<QuotaResponse> {
  const usedTokens = Number((await store.get(quotaKey(deviceId, now))) ?? 0);
  return {
    day: utcDay(now),
    usedTokens,
    limitTokens,
    remainingTokens: Math.max(0, limitTokens - usedTokens),
    resetsAt: new Date((Math.floor(now / DAY_MS) + 1) * DAY_MS).toISOString(),
  };
}

export async function recordUsage(
  store: KeyValueStore,
  deviceId: string,
  now: number,
  tokens: number,
): Promise<void> {
  if (tokens <= 0) return;
  // Two days of TTL: the counter outlives its own UTC day, then disappears on its own.
  await store.incrBy(quotaKey(deviceId, now), tokens, 2 * 86_400);
}
