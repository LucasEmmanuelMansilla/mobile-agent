import type { LanguageTier } from '@baqueano/protocol';

import type { ModelProvider } from './ports';

export interface ProxyConfig {
  /** AI Gateway model ids per logical tier. */
  tiers: Record<LanguageTier, string>;
  embedModel: string;
  /** Baqueano's voice: a speech model on the Gateway, its voice and how it should sound. */
  speech: { model: string; voice: string; instructions: string };
  dailyTokenLimit: number;
  requestsPerMinute: number;
  maxOutputTokens: number;
  deviceTokenTtlSeconds: number;
}

type Env = Record<string, string | undefined>;

/**
 * Defaults are models available on the AI Gateway free tier (Dec 2026), with structured output
 * and, for `vision`, image input. Point a tier at a stronger model per deployment via env
 * (e.g. MODEL_SMART=anthropic/claude-sonnet-5.5) once the team has paid Gateway credit.
 */
const DEFAULT_TIERS: Record<LanguageTier, string> = {
  fast: 'openai/gpt-5.4-nano',
  smart: 'openai/gpt-4.1-mini',
  vision: 'openai/gpt-4.1-mini',
};
const DEFAULT_EMBED_MODEL = 'google/text-multilingual-embedding-002';
/** Chosen by the owner on 2026-12-17 from samples: it follows accent and tone instructions. */
const DEFAULT_SPEECH_MODEL = 'google/gemini-3.8-flash-tts';
const DEFAULT_VOICE = 'Kore';
const VOICE_INSTRUCTIONS =
  'Hablá en español rioplatense de Argentina, con voseo y entonación porteña. ' +
  'Tono cálido, tranquilo y cercano, como una persona que ayuda a un amigo. ' +
  'Ritmo natural, sin sonar a locutor ni a máquina.';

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
    speech: {
      model: env.MODEL_SPEECH ?? DEFAULT_SPEECH_MODEL,
      voice: env.VOICE_NAME ?? DEFAULT_VOICE,
      instructions: VOICE_INSTRUCTIONS,
    },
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
    speech: () => config.speech.model,
  };
}
