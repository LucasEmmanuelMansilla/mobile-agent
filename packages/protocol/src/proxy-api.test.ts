import { describe, expect, it } from 'vitest';

import {
  embedRequestSchema,
  MAX_SPEECH_CHARS,
  speechRequestSchema,
  generateRequestSchema,
  MAX_EMBED_VALUES,
  MAX_MESSAGES,
  redeemRequestSchema,
} from './proxy-api';

const schema = { type: 'object', properties: { done: { type: 'boolean' } } };

describe('redeemRequestSchema', () => {
  it('accepts a trimmed invitation code', () => {
    expect(redeemRequestSchema.parse({ code: '  BAQ-1234  ' })).toEqual({ code: 'BAQ-1234' });
  });

  it('rejects empty codes and unknown fields', () => {
    expect(redeemRequestSchema.safeParse({ code: '   ' }).success).toBe(false);
    expect(redeemRequestSchema.safeParse({ code: 'x', extra: 1 }).success).toBe(false);
  });
});

describe('generateRequestSchema', () => {
  it('accepts a text request and defaults stream to false', () => {
    const parsed = generateRequestSchema.parse({
      tier: 'smart',
      system: 'You operate an Android phone.',
      messages: [{ role: 'user', content: 'Turn on dark mode' }],
      schema,
    });
    expect(parsed.stream).toBe(false);
    expect(parsed.messages).toHaveLength(1);
  });

  it('accepts image parts for the vision tier', () => {
    const result = generateRequestSchema.safeParse({
      tier: 'vision',
      system: 's',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'What is on screen?' },
            { type: 'image', image: 'aGVsbG8=', mediaType: 'image/png' },
          ],
        },
      ],
      schema,
    });
    expect(result.success).toBe(true);
  });

  it('rejects image parts outside the vision tier', () => {
    const result = generateRequestSchema.safeParse({
      tier: 'fast',
      system: 's',
      messages: [
        { role: 'user', content: [{ type: 'image', image: 'aGVsbG8=', mediaType: 'image/png' }] },
      ],
      schema,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/vision/);
  });

  it('only accepts plain text from the assistant', () => {
    const result = generateRequestSchema.safeParse({
      tier: 'vision',
      system: 's',
      messages: [{ role: 'assistant', content: [{ type: 'text', text: 'hi' }] }],
      schema,
    });
    expect(result.success).toBe(false);
  });

  it('rejects unknown tiers, empty and oversized conversations', () => {
    const base = { system: 's', schema };
    const msg = { role: 'user', content: 'hi' };
    expect(
      generateRequestSchema.safeParse({ ...base, tier: 'embed', messages: [msg] }).success,
    ).toBe(false);
    expect(generateRequestSchema.safeParse({ ...base, tier: 'fast', messages: [] }).success).toBe(
      false,
    );
    const tooMany = Array.from({ length: MAX_MESSAGES + 1 }, () => msg);
    expect(
      generateRequestSchema.safeParse({ ...base, tier: 'fast', messages: tooMany }).success,
    ).toBe(false);
  });

  it('requires an object JSON schema for the output', () => {
    const msg = { role: 'user', content: 'hi' };
    const parse = (s: unknown) =>
      generateRequestSchema.safeParse({ tier: 'fast', system: 's', messages: [msg], schema: s })
        .success;
    expect(parse({ type: 'array' })).toBe(false);
    expect(parse('object')).toBe(false);
    expect(parse(schema)).toBe(true);
  });
});

describe('embedRequestSchema', () => {
  it('accepts between 1 and MAX_EMBED_VALUES non-empty values', () => {
    expect(embedRequestSchema.safeParse({ values: ['a'] }).success).toBe(true);
    expect(embedRequestSchema.safeParse({ values: [] }).success).toBe(false);
    expect(embedRequestSchema.safeParse({ values: [''] }).success).toBe(false);
    const tooMany = Array.from({ length: MAX_EMBED_VALUES + 1 }, () => 'a');
    expect(embedRequestSchema.safeParse({ values: tooMany }).success).toBe(false);
  });
});

describe('speechRequestSchema', () => {
  it('accepts one non-blank text up to MAX_SPEECH_CHARS', () => {
    expect(speechRequestSchema.safeParse({ text: 'Listo, ya abrí WhatsApp.' }).success).toBe(true);
    expect(speechRequestSchema.safeParse({ text: '' }).success).toBe(false);
    expect(speechRequestSchema.safeParse({ text: '   ' }).success).toBe(false);
    expect(speechRequestSchema.safeParse({ text: 'a'.repeat(MAX_SPEECH_CHARS + 1) }).success).toBe(
      false,
    );
    expect(speechRequestSchema.safeParse({ text: 'hola', voice: 'Kore' }).success).toBe(false);
  });
});
