import { simulateReadableStream } from 'ai';
import { MockEmbeddingModelV4, MockLanguageModelV4, MockSpeechModelV4 } from 'ai/test';
import { describe, expect, it } from 'vitest';

import { createApp } from './app';
import { createInvitation } from './auth/invitations';
import { loadConfig } from './config';
import { MemoryStore } from './store/memory-store';
import { fixedClock } from './testing';

const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);
const SCHEMA = {
  type: 'object',
  properties: { action: { type: 'string' } },
  required: ['action'],
  additionalProperties: false,
};

function usage(input: number, output: number) {
  return {
    inputTokens: { total: input, noCache: input, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: output, text: output, reasoning: undefined },
  };
}

function textModel(text: string, tokens: readonly [number, number] = [100, 20]) {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: 'text', text }],
      finishReason: { unified: 'stop', raw: undefined },
      usage: usage(tokens[0], tokens[1]),
      warnings: [],
    }),
  });
}

function streamingModel(deltas: string[]) {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: 'text-start', id: 't' },
          ...deltas.map((delta) => ({ type: 'text-delta' as const, id: 't', delta })),
          { type: 'text-end', id: 't' },
          {
            type: 'finish',
            finishReason: { unified: 'stop', raw: undefined },
            logprobs: undefined,
            usage: usage(50, 10),
          },
        ],
      }),
    }),
  });
}

/** A WAV header (RIFF....WAVE) is enough for the SDK to tell the media type. */
const WAV = new Uint8Array([...Buffer.from('RIFF'), 36, 0, 0, 0, ...Buffer.from('WAVEfmt ')]);

type SpeechCall = Parameters<MockSpeechModelV4['doGenerate']>[0];

/** A voice model that records what it was asked to say (the mock does not). */
function speechModel(fail = false) {
  const calls: SpeechCall[] = [];
  const model = new MockSpeechModelV4({
    doGenerate: async (options) => {
      calls.push(options);
      if (fail) throw new Error('voice provider down');
      return {
        audio: WAV,
        warnings: [],
        response: { timestamp: new Date(NOW), modelId: 'tts', headers: {} },
      };
    },
  });
  return Object.assign(model, { calls });
}

interface SetupOptions {
  model?: MockLanguageModelV4;
  speaker?: ReturnType<typeof speechModel>;
  env?: Record<string, string>;
}

async function setup(options: SetupOptions = {}) {
  const clock = fixedClock(NOW);
  const store = new MemoryStore(clock);
  const model = options.model ?? textModel('{"action":"tap"}');
  const embedder = new MockEmbeddingModelV4({
    maxEmbeddingsPerCall: 64,
    doEmbed: async ({ values }) => ({
      embeddings: values.map((_, i) => [i, 0.5]),
      usage: { tokens: 7 },
      warnings: [],
    }),
  });
  const speaker = options.speaker ?? speechModel();
  const logs: [string, Record<string, unknown>][] = [];
  const app = createApp({
    log: (event, details) => logs.push([event, details]),
    store,
    clock,
    config: loadConfig({ DAILY_TOKEN_LIMIT: '1000', REQUESTS_PER_MINUTE: '5', ...options.env }),
    models: { language: () => model, embedding: () => embedder, speech: () => speaker },
  });
  await createInvitation(store, { code: 'BAQ-GOOD', maxUses: 5 });
  return { app, clock, store, model, embedder, speaker, logs };
}

type App = Awaited<ReturnType<typeof setup>>['app'];

function post(app: App, path: string, body: unknown, token?: string) {
  return app.request(path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

async function redeem(app: App): Promise<string> {
  const res = await post(app, '/v1/auth/redeem', { code: 'BAQ-GOOD' });
  const body = (await res.json()) as { token: string };
  return body.token;
}

const generateBody = {
  tier: 'smart',
  system: 'You operate an Android phone.',
  messages: [{ role: 'user', content: 'Turn on dark mode' }],
  schema: SCHEMA,
};

describe('POST /v1/auth/redeem', () => {
  it('exchanges a valid invitation for a device token', async () => {
    const { app } = await setup();
    const res = await post(app, '/v1/auth/redeem', { code: 'BAQ-GOOD' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      token: expect.any(String),
      deviceId: expect.any(String),
    });
  });

  it('rejects unknown and exhausted invitations', async () => {
    const { app, store } = await setup();
    await createInvitation(store, { code: 'ONCE', maxUses: 1 });
    await post(app, '/v1/auth/redeem', { code: 'ONCE' });

    const unknown = await post(app, '/v1/auth/redeem', { code: 'NOPE' });
    const exhausted = await post(app, '/v1/auth/redeem', { code: 'ONCE' });
    expect([unknown.status, await unknown.json()]).toEqual([403, { error: 'invalid_invitation' }]);
    expect([exhausted.status, await exhausted.json()]).toEqual([
      410,
      { error: 'invitation_exhausted' },
    ]);
  });

  it('rejects malformed bodies', async () => {
    const { app } = await setup();
    expect((await post(app, '/v1/auth/redeem', '{not json')).status).toBe(400);
    expect((await post(app, '/v1/auth/redeem', { code: '' })).status).toBe(400);
  });

  it('rate limits guesses per client address', async () => {
    const { app } = await setup();
    const statuses = [];
    for (let i = 0; i < 11; i++)
      statuses.push((await post(app, '/v1/auth/redeem', { code: `X${i}` })).status);
    expect(statuses.slice(0, 10).every((s) => s === 403)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

describe('authentication', () => {
  it('rejects requests without a valid bearer token', async () => {
    const { app } = await setup();
    const missing = await app.request('/v1/quota');
    const wrong = await app.request('/v1/quota', { headers: { authorization: 'Bearer nope' } });
    expect(missing.status).toBe(401);
    expect(await wrong.json()).toEqual({ error: 'unauthorized' });
  });
});

describe('GET /v1/quota', () => {
  it('reports the daily token budget of the device', async () => {
    const { app } = await setup();
    const token = await redeem(app);
    const res = await app.request('/v1/quota', { headers: { authorization: `Bearer ${token}` } });
    expect(await res.json()).toEqual({
      day: '2026-12-15',
      usedTokens: 0,
      limitTokens: 1000,
      remainingTokens: 1000,
      resetsAt: '2026-12-16T00:00:00.000Z',
    });
  });
});

describe('POST /v1/generate', () => {
  it('returns the structured output and charges its tokens to the device', async () => {
    const { app, model } = await setup();
    const token = await redeem(app);

    const res = await post(app, '/v1/generate', generateBody, token);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      output: { action: 'tap' },
      usage: { inputTokens: 100, outputTokens: 20, totalTokens: 120 },
    });
    const call = model.doGenerateCalls[0];
    expect(call?.maxOutputTokens).toBe(2048);
    expect(JSON.stringify(call?.prompt)).toContain('You operate an Android phone.');
    expect(JSON.stringify(call?.prompt)).toContain('Turn on dark mode');

    const quota = await app.request('/v1/quota', { headers: { authorization: `Bearer ${token}` } });
    expect(await quota.json()).toMatchObject({ usedTokens: 120 });
  });

  it('forwards screenshots to the vision tier', async () => {
    const { app, model } = await setup();
    const token = await redeem(app);
    const body = {
      ...generateBody,
      tier: 'vision',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'What is on screen?' },
            { type: 'image', image: 'aGVsbG8=', mediaType: 'image/png' },
          ],
        },
      ],
    };
    expect((await post(app, '/v1/generate', body, token)).status).toBe(200);
    expect(JSON.stringify(model.doGenerateCalls[0]?.prompt)).toContain('image/png');
  });

  it('rejects invalid requests without calling the model', async () => {
    const { app, model } = await setup();
    const token = await redeem(app);
    const res = await post(app, '/v1/generate', { ...generateBody, tier: 'huge' }, token);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'bad_request', message: expect.any(String) });
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  // Schema conformance is checked on the device (core parses every output with zod);
  // the proxy only rejects outputs that are not JSON at all.
  it('reports outputs that are not JSON', async () => {
    const { app } = await setup({ model: textModel('I would tap the button') });
    const token = await redeem(app);
    const res = await post(app, '/v1/generate', generateBody, token);
    expect([res.status, await res.json()]).toEqual([502, { error: 'invalid_model_output' }]);

    // The tokens were spent upstream, so they still count.
    const quota = await app.request('/v1/quota', { headers: { authorization: `Bearer ${token}` } });
    expect(await quota.json()).toMatchObject({ usedTokens: 120 });
  });

  it('reports upstream failures without leaking details', async () => {
    const failing = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new Error('provider exploded with secret details');
      },
    });
    const { app, logs } = await setup({ model: failing });
    const token = await redeem(app);
    const res = await post(app, '/v1/generate', generateBody, token);
    expect([res.status, await res.json()]).toEqual([502, { error: 'upstream_error' }]);

    // Operators still see what failed, but never the provider message or the prompt.
    expect(logs).toEqual([['generate_failed', { name: 'Error' }]]);
    expect(JSON.stringify(logs)).not.toContain('secret details');
  });

  it('refuses work once the daily quota is spent', async () => {
    const { app, model } = await setup({ model: textModel('{"action":"tap"}', [900, 200]) });
    const token = await redeem(app);
    expect((await post(app, '/v1/generate', generateBody, token)).status).toBe(200);

    const res = await post(app, '/v1/generate', generateBody, token);
    expect([res.status, await res.json()]).toEqual([429, { error: 'quota_exceeded' }]);
    expect(model.doGenerateCalls).toHaveLength(1);
  });

  it('rate limits each device per minute', async () => {
    const { app } = await setup({ env: { REQUESTS_PER_MINUTE: '1' } });
    const token = await redeem(app);
    await post(app, '/v1/generate', generateBody, token);
    const res = await post(app, '/v1/generate', generateBody, token);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
    expect(await res.json()).toEqual({ error: 'rate_limited' });
  });

  it('rejects oversized bodies', async () => {
    const { app } = await setup();
    const token = await redeem(app);
    const huge = { ...generateBody, system: 'x'.repeat(5 * 1024 * 1024) };
    expect((await post(app, '/v1/generate', huge, token)).status).toBe(413);
  });

  it('never persists prompt content', async () => {
    const { app, store } = await setup();
    const token = await redeem(app);
    await post(app, '/v1/generate', generateBody, token);
    const dump = JSON.stringify([...store.entries()]);
    expect(dump).not.toContain('dark mode');
    expect(dump).not.toContain('Android phone');
  });

  it('streams partial outputs and a final result over SSE', async () => {
    const { app } = await setup({ model: streamingModel(['{"act', 'ion":"t', 'ap"}']) });
    const token = await redeem(app);

    const res = await post(app, '/v1/generate', { ...generateBody, stream: true }, token);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const text = await res.text();

    expect(text).toContain('event: partial');
    expect(text).toContain(
      `event: result\ndata: ${JSON.stringify({
        output: { action: 'tap' },
        usage: { inputTokens: 50, outputTokens: 10, totalTokens: 60 },
      })}`,
    );
    const quota = await app.request('/v1/quota', { headers: { authorization: `Bearer ${token}` } });
    expect(await quota.json()).toMatchObject({ usedTokens: 60 });
  });

  it('ends the stream with an error event when the output is not JSON', async () => {
    const { app } = await setup({ model: streamingModel(['I would ', 'tap it']) });
    const token = await redeem(app);
    const text = await (
      await post(app, '/v1/generate', { ...generateBody, stream: true }, token)
    ).text();
    expect(text).toContain(
      `event: error\ndata: ${JSON.stringify({ error: 'invalid_model_output' })}`,
    );
    expect(text).not.toContain('event: result');
  });

  it('ends the stream with an upstream error event when the provider fails', async () => {
    const failing = new MockLanguageModelV4({
      doStream: async () => {
        throw new Error('provider exploded');
      },
    });
    const { app, logs } = await setup({ model: failing });
    const token = await redeem(app);
    const text = await (
      await post(app, '/v1/generate', { ...generateBody, stream: true }, token)
    ).text();
    expect(text).toContain(`event: error\ndata: ${JSON.stringify({ error: 'upstream_error' })}`);
    expect(text).not.toContain('provider exploded');
    expect(logs.map(([event]) => event)).toEqual(['generate_stream_failed']);
  });
});

describe('POST /v1/embed', () => {
  it('returns one embedding per value and charges its tokens', async () => {
    const { app, embedder } = await setup();
    const token = await redeem(app);

    const res = await post(app, '/v1/embed', { values: ['hola', 'chau'] }, token);

    expect(await res.json()).toEqual({
      embeddings: [
        [0, 0.5],
        [1, 0.5],
      ],
      usage: { tokens: 7 },
    });
    expect(embedder.doEmbedCalls[0]?.values).toEqual(['hola', 'chau']);
    const quota = await app.request('/v1/quota', { headers: { authorization: `Bearer ${token}` } });
    expect(await quota.json()).toMatchObject({ usedTokens: 7 });
  });

  it('rejects invalid requests', async () => {
    const { app } = await setup();
    const token = await redeem(app);
    expect((await post(app, '/v1/embed', { values: [] }, token)).status).toBe(400);
  });

  it('reports upstream failures', async () => {
    const { app, embedder, logs } = await setup();
    embedder.doEmbed = async () => {
      throw Object.assign(new Error('down'), { statusCode: 503 });
    };
    const token = await redeem(app);
    const res = await post(app, '/v1/embed', { values: ['hola'] }, token);
    expect([res.status, await res.json()]).toEqual([502, { error: 'upstream_error' }]);
    expect(logs).toEqual([['embed_failed', { name: 'Error', statusCode: 503 }]]);
  });

  it('refuses work once the daily quota is spent', async () => {
    const { app, store } = await setup();
    const token = await redeem(app);
    const quota = (await (
      await app.request('/v1/quota', { headers: { authorization: `Bearer ${token}` } })
    ).json()) as { day: string };
    const deviceKey = [...store.entries()]
      .find(([k]) => k.startsWith('rl:dev_'))?.[0]
      .split(':')[1];
    await store.incrBy(`quota:${deviceKey}:${quota.day}`, 1000);
    const res = await post(app, '/v1/embed', { values: ['hola'] }, token);
    expect([res.status, await res.json()]).toEqual([429, { error: 'quota_exceeded' }]);
  });
});

describe('POST /v1/speech', () => {
  it('says the text with the configured voice and style, as base64 audio', async () => {
    const { app, speaker } = await setup({ env: { VOICE_NAME: 'Kore' } });
    const token = await redeem(app);
    const res = await post(app, '/v1/speech', { text: 'Listo, ya abrí WhatsApp.' }, token);

    expect(res.status).toBe(200);
    const body = (await res.json()) as { audio: string; mediaType: string };
    expect(Buffer.from(body.audio, 'base64')).toEqual(Buffer.from(WAV));
    expect(body.mediaType).toBe('audio/wav');
    const call = speaker.calls[0];
    expect(call?.text).toBe('Listo, ya abrí WhatsApp.');
    expect(call?.voice).toBe('Kore');
    expect(call?.instructions).toMatch(/rioplatense/i);
  });

  it('charges the spoken characters to the daily quota', async () => {
    const { app } = await setup();
    const token = await redeem(app);
    await post(app, '/v1/speech', { text: 'Hola' }, token);
    const quota = (await (
      await app.request('/v1/quota', { headers: { authorization: `Bearer ${token}` } })
    ).json()) as {
      usedTokens: number;
    };
    expect(quota.usedTokens).toBe(4);
  });

  it('needs a device token, a valid text and quota left', async () => {
    const { app } = await setup({ env: { DAILY_TOKEN_LIMIT: '3' } });
    expect((await post(app, '/v1/speech', { text: 'Hola' })).status).toBe(401);
    const token = await redeem(app);
    expect((await post(app, '/v1/speech', { text: '' }, token)).status).toBe(400);
    await post(app, '/v1/speech', { text: 'Hola' }, token);
    const over = await post(app, '/v1/speech', { text: 'Hola' }, token);
    expect([over.status, await over.json()]).toEqual([429, { error: 'quota_exceeded' }]);
  });

  it('reports a failing voice provider without logging what was to be said', async () => {
    const { app, logs } = await setup({ speaker: speechModel(true) });
    const token = await redeem(app);
    const res = await post(app, '/v1/speech', { text: 'Juan te escribió: llego tarde' }, token);
    expect([res.status, await res.json()]).toEqual([502, { error: 'upstream_error' }]);
    expect(logs.map(([event]) => event)).toEqual(['speech_failed']);
    expect(JSON.stringify(logs)).not.toContain('Juan');
  });
});
