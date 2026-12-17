import {
  embedRequestSchema,
  type ErrorResponse,
  type GenerateRequest,
  generateRequestSchema,
  type ProxyErrorCode,
  redeemRequestSchema,
  type SpeechResponse,
  speechRequestSchema,
  type TokenUsage,
} from '@baqueano/protocol';
import {
  embedMany,
  generateSpeech,
  generateText,
  type JSONSchema7,
  jsonSchema,
  type LanguageModelUsage,
  type ModelMessage,
  NoObjectGeneratedError,
  Output,
  streamText,
} from 'ai';
import { type Context, Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { streamSSE } from 'hono/streaming';
import type { z } from 'zod';

import { type Device, findDevice, redeemInvitation } from './auth/invitations';
import type { ProxyConfig } from './config';
import { errorMetadata } from './errors';
import { consumeRateLimit, dailyQuota, recordUsage } from './limits/limits';
import type { Clock, KeyValueStore, ModelProvider } from './ports';

export interface AppDeps {
  store: KeyValueStore;
  clock: Clock;
  config: ProxyConfig;
  models: ModelProvider;
  /** Operational log for failures. Receives error metadata only, never prompts or outputs. */
  log?: (event: string, details: Record<string, unknown>) => void;
}

type Env = { Variables: { device: Device } };
type Ctx = Context<Env>;

/** Screenshots travel as base64; 4 MiB fits a downscaled one with room to spare. */
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const REDEEM_ATTEMPTS_PER_MINUTE = 10;

function fail(c: Context, status: ContentfulStatusCode, error: ProxyErrorCode, message?: string) {
  const body: ErrorResponse = message === undefined ? { error } : { error, message };
  return c.json(body, status);
}

async function readBody<S extends z.ZodType>(
  c: Context,
  schema: S,
): Promise<{ ok: true; value: z.infer<S> } | { ok: false; message: string }> {
  let json: unknown;
  try {
    json = await c.req.json();
  } catch {
    return { ok: false, message: 'Body must be JSON' };
  }
  const parsed = schema.safeParse(json);
  if (parsed.success) return { ok: true, value: parsed.data };
  const issue = parsed.error.issues[0];
  return { ok: false, message: `${issue?.path.join('.') ?? ''}: ${issue?.message ?? 'invalid'}` };
}

function toUsage(usage: LanguageModelUsage): TokenUsage {
  const inputTokens = usage.inputTokens ?? 0;
  const outputTokens = usage.outputTokens ?? 0;
  return {
    inputTokens,
    outputTokens,
    totalTokens: usage.totalTokens ?? inputTokens + outputTokens,
  };
}

function toModelMessages(messages: GenerateRequest['messages']): ModelMessage[] {
  return messages.map((message): ModelMessage => {
    if (message.role === 'assistant' || typeof message.content === 'string') {
      return { role: message.role, content: message.content } as ModelMessage;
    }
    return {
      role: 'user',
      content: message.content.map((part) =>
        part.type === 'text'
          ? { type: 'text', text: part.text }
          : { type: 'image', image: part.image, mediaType: part.mediaType },
      ),
    };
  });
}

function classify(error: unknown): ProxyErrorCode {
  return NoObjectGeneratedError.isInstance(error) ? 'invalid_model_output' : 'upstream_error';
}

const consoleLog = (event: string, details: Record<string, unknown>) => {
  console.error(`[proxy] ${event}`, details);
};

export function createApp({ store, clock, config, models, log = consoleLog }: AppDeps) {
  const app = new Hono<Env>();

  app.use(
    '/v1/*',
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) => fail(c, 413, 'bad_request', 'Body too large'),
    }),
  );

  app.post('/v1/auth/redeem', async (c) => {
    const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    const limit = await consumeRateLimit(
      store,
      `rl-redeem:${ip}`,
      clock.now(),
      REDEEM_ATTEMPTS_PER_MINUTE,
    );
    if (!limit.allowed) {
      c.header('Retry-After', String(limit.retryAfterSeconds));
      return fail(c, 429, 'rate_limited');
    }

    const body = await readBody(c, redeemRequestSchema);
    if (!body.ok) return fail(c, 400, 'bad_request', body.message);

    const result = await redeemInvitation(store, body.value.code, {
      now: clock.now(),
      tokenTtlSeconds: config.deviceTokenTtlSeconds,
    });
    if (!result.ok) return fail(c, result.error === 'invalid_invitation' ? 403 : 410, result.error);
    return c.json(result.value);
  });

  // Everything below requires a device token and counts against the device's rate limit.
  const authed = new Hono<Env>();

  authed.use(async (c, next) => {
    const header = c.req.header('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : '';
    const device = token === '' ? null : await findDevice(store, token);
    if (device === null) return fail(c, 401, 'unauthorized');
    c.set('device', device);

    const limit = await consumeRateLimit(
      store,
      `rl:${device.deviceId}`,
      clock.now(),
      config.requestsPerMinute,
    );
    if (!limit.allowed) {
      c.header('Retry-After', String(limit.retryAfterSeconds));
      return fail(c, 429, 'rate_limited');
    }
    await next();
    return undefined;
  });

  const quotaOf = (c: Ctx) =>
    dailyQuota(store, c.get('device').deviceId, clock.now(), config.dailyTokenLimit);
  const charge = (c: Ctx, tokens: number) =>
    recordUsage(store, c.get('device').deviceId, clock.now(), tokens);

  authed.get('/quota', async (c) => c.json(await quotaOf(c)));

  authed.post('/generate', async (c) => {
    const body = await readBody(c, generateRequestSchema);
    if (!body.ok) return fail(c, 400, 'bad_request', body.message);
    if ((await quotaOf(c)).remainingTokens <= 0) return fail(c, 429, 'quota_exceeded');

    const request = body.value;
    const call = {
      model: models.language(request.tier),
      system: request.system,
      messages: toModelMessages(request.messages),
      output: Output.object({ schema: jsonSchema(request.schema as JSONSchema7) }),
      maxOutputTokens: config.maxOutputTokens,
    };

    if (request.stream) return streamGenerate(c, call);

    try {
      const result = await generateText(call);
      const usage = toUsage(result.totalUsage);
      await charge(c, usage.totalTokens);
      return c.json({ output: result.output, usage });
    } catch (error) {
      // Invalid outputs were still produced (and paid for) upstream.
      if (NoObjectGeneratedError.isInstance(error) && error.usage) {
        await charge(c, toUsage(error.usage).totalTokens);
      }
      const code = classify(error);
      if (code === 'upstream_error') log('generate_failed', errorMetadata(error));
      return fail(c, 502, code);
    }
  });

  function streamGenerate(c: Ctx, call: Parameters<typeof streamText>[0]) {
    return streamSSE(c, async (sse) => {
      let streamError: unknown;
      const result = streamText({
        ...call,
        onError: ({ error }) => {
          streamError = error;
        },
      });
      try {
        for await (const partial of result.partialOutputStream) {
          await sse.writeSSE({ event: 'partial', data: JSON.stringify(partial) });
        }
        const output = await result.output;
        const usage = toUsage(await result.totalUsage);
        await charge(c, usage.totalTokens);
        await sse.writeSSE({ event: 'result', data: JSON.stringify({ output, usage }) });
      } catch (error) {
        const failure = streamError ?? error;
        const body: ErrorResponse = { error: classify(failure) };
        if (body.error === 'upstream_error') log('generate_stream_failed', errorMetadata(failure));
        await sse.writeSSE({ event: 'error', data: JSON.stringify(body) });
      }
    });
  }

  authed.post('/embed', async (c) => {
    const body = await readBody(c, embedRequestSchema);
    if (!body.ok) return fail(c, 400, 'bad_request', body.message);
    if ((await quotaOf(c)).remainingTokens <= 0) return fail(c, 429, 'quota_exceeded');

    try {
      const result = await embedMany({ model: models.embedding(), values: body.value.values });
      const tokens = result.usage.tokens;
      await charge(c, tokens);
      return c.json({ embeddings: result.embeddings, usage: { tokens } });
    } catch (error) {
      log('embed_failed', errorMetadata(error));
      return fail(c, 502, 'upstream_error');
    }
  });

  // Baqueano's voice. Charged by spoken characters; the text itself is never logged.
  authed.post('/speech', async (c) => {
    const body = await readBody(c, speechRequestSchema);
    if (!body.ok) return fail(c, 400, 'bad_request', body.message);
    if ((await quotaOf(c)).remainingTokens <= 0) return fail(c, 429, 'quota_exceeded');

    const { text } = body.value;
    try {
      const { audio } = await generateSpeech({
        model: models.speech(),
        text,
        voice: config.speech.voice,
        instructions: config.speech.instructions,
        language: 'es',
      });
      await charge(c, text.length);
      const response: SpeechResponse = { audio: audio.base64, mediaType: audio.mediaType };
      return c.json(response);
    } catch (error) {
      log('speech_failed', errorMetadata(error));
      return fail(c, 502, 'upstream_error');
    }
  });

  app.route('/v1', authed);

  app.onError((_error, c) => fail(c, 500, 'internal_error'));

  return app;
}
