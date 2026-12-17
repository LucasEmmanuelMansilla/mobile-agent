import { describe, expect, it } from 'vitest';

import { gatewayModels, loadConfig } from './config';

describe('loadConfig', () => {
  it('has sensible defaults', () => {
    const config = loadConfig({});
    expect(config.tiers.fast).toMatch(/^[a-z]+\/.+/);
    expect(config.tiers.smart).toMatch(/^[a-z]+\/.+/);
    expect(config.tiers.vision).toMatch(/^[a-z]+\/.+/);
    expect(config.embedModel).toMatch(/^[a-z]+\/.+/);
    expect(config.dailyTokenLimit).toBeGreaterThan(0);
    expect(config.requestsPerMinute).toBeGreaterThan(0);
  });

  it('reads overrides from the environment', () => {
    const config = loadConfig({
      MODEL_SMART: 'openai/gpt-x',
      MODEL_EMBED: 'openai/embed-x',
      DAILY_TOKEN_LIMIT: '5000',
      REQUESTS_PER_MINUTE: '7',
      MAX_OUTPUT_TOKENS: '512',
      DEVICE_TOKEN_TTL_DAYS: '3',
    });
    expect(config.tiers.smart).toBe('openai/gpt-x');
    expect(config.embedModel).toBe('openai/embed-x');
    expect(config.dailyTokenLimit).toBe(5000);
    expect(config.requestsPerMinute).toBe(7);
    expect(config.maxOutputTokens).toBe(512);
    expect(config.deviceTokenTtlSeconds).toBe(3 * 86_400);
  });

  it('speaks with Gemini TTS by default, in a Rioplatense voice that can be changed', () => {
    const config = loadConfig({});
    expect(config.speech.model).toBe('google/gemini-3.8-flash-tts');
    expect(config.speech.voice).toBe('Kore');
    expect(config.speech.instructions).toMatch(/rioplatense/i);
    const custom = loadConfig({ MODEL_SPEECH: 'elevenlabs/eleven-v4-turbo', VOICE_NAME: 'abc123' });
    expect(custom.speech).toMatchObject({ model: 'elevenlabs/eleven-v4-turbo', voice: 'abc123' });
  });

  it('fails fast on invalid numbers', () => {
    expect(() => loadConfig({ DAILY_TOKEN_LIMIT: 'lots' })).toThrow(/DAILY_TOKEN_LIMIT/);
    expect(() => loadConfig({ REQUESTS_PER_MINUTE: '0' })).toThrow(/REQUESTS_PER_MINUTE/);
  });
});

describe('gatewayModels', () => {
  it('maps tiers to the configured gateway model ids', () => {
    const config = loadConfig({ MODEL_FAST: 'a/fast', MODEL_EMBED: 'a/embed' });
    const models = gatewayModels(config);
    expect(models.language('fast')).toBe('a/fast');
    expect(models.embedding()).toBe('a/embed');
  });
});
