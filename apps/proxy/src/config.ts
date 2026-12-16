import type { LanguageTier } from '@baqueano/protocol';

import type { ModelProvider } from './ports';

export interface ProxyConfig {
  /** AI Gateway model ids per logical tier. */
  tiers: Record<LanguageTier, string>;
  embedModel: string;
  dailyTokenLimit: number;
  requestsPerMinute: number;
  maxOutputTokens: number;
  deviceTokenTtlSeconds: number;
}

type Env = Record<string, string | undefined>;

/** Defaults picked from the AI Gateway catalog (Dec 2026); override per deployment via env. */
const DEFAULT_TIERS: Record<LanguageTier, string> = {
  fast: 'anthropic/claude-haiku-5.5',
  smart: 'anthropic/claude-sonnet-5.5',
  vision: 'google/gemini-3.8-flash',
};
const DEFAULT_EMBED_MODEL = 'google/gemini-embedding-2';

function positiveInt(env: Env, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer, got "${raw}"`);
  }
  return value;
}

export function loadConfig(env: Env): ProxyConfig {
  return {
    tiers: {
      fast: env.MODEL_FAST ?? DEFAULT_TIERS.fast,
      smart: env.MODEL_SMART ?? DEFAULT_TIERS.smart,
      vision: env.MODEL_VISION ?? DEFAULT_TIERS.vision,
    },
    embedModel: env.MODEL_EMBED ?? DEFAULT_EMBED_MODEL,
    dailyTokenLimit: positiveInt(env, 'DAILY_TOKEN_LIMIT', 300_000),
    requestsPerMinute: positiveInt(env, 'REQUESTS_PER_MINUTE', 30),
    maxOutputTokens: positiveInt(env, 'MAX_OUTPUT_TOKENS', 2_048),
    deviceTokenTtlSeconds: positiveInt(env, 'DEVICE_TOKEN_TTL_DAYS', 90) * 86_400,
  };
}

/** Plain `provider/model` strings resolve through the AI Gateway (the AI SDK default provider). */
export function gatewayModels(config: ProxyConfig): ModelProvider {
  return {
    language: (tier) => config.tiers[tier],
    embedding: () => config.embedModel,
  };
}
