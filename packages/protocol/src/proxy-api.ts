import { z } from 'zod';

/**
 * Wire contract between the app and the Baqueano proxy (v1).
 * Prompts are built on the device (core); the proxy only routes them to a model tier,
 * enforces invitations, quotas and limits, and never persists content.
 */

export const MAX_MESSAGES = 40;
export const MAX_TEXT_CHARS = 60_000;
export const MAX_EMBED_VALUES = 64;
export const MAX_EMBED_CHARS = 8_000;
/** One spoken reply: a sentence or two, sometimes a read message. */
export const MAX_SPEECH_CHARS = 600;

/** Logical model tiers; the proxy maps each one to a concrete model. */
export const languageTiers = ['fast', 'smart', 'vision'] as const;
export type LanguageTier = (typeof languageTiers)[number];

export const redeemRequestSchema = z.strictObject({
  code: z.string().trim().min(1).max(64),
});
export type RedeemRequest = z.infer<typeof redeemRequestSchema>;

export interface RedeemResponse {
  token: string;
  deviceId: string;
}

const textPartSchema = z.strictObject({
  type: z.literal('text'),
  text: z.string().max(MAX_TEXT_CHARS),
});

const imagePartSchema = z.strictObject({
  type: z.literal('image'),
  /** Base64 without a data: prefix. */
  image: z.string().min(1),
  mediaType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
});

/** Users may attach screenshots; earlier assistant turns are plain text. */
const messageSchema = z.discriminatedUnion('role', [
  z.strictObject({
    role: z.literal('user'),
    content: z.union([
      z.string().max(MAX_TEXT_CHARS),
      z.array(z.discriminatedUnion('type', [textPartSchema, imagePartSchema])).min(1),
    ]),
  }),
  z.strictObject({
    role: z.literal('assistant'),
    content: z.string().max(MAX_TEXT_CHARS),
  }),
]);
export type ProxyMessage = z.infer<typeof messageSchema>;

const objectJsonSchema = z.looseObject({ type: z.literal('object') });

export const generateRequestSchema = z
  .strictObject({
    tier: z.enum(languageTiers),
    system: z.string().max(MAX_TEXT_CHARS),
    messages: z.array(messageSchema).min(1).max(MAX_MESSAGES),
    /** JSON Schema (draft 7) of the structured output; must describe an object. */
    schema: objectJsonSchema,
    /** When true the response is an SSE stream of partial outputs. */
    stream: z.boolean().default(false),
  })
  .refine((req) => req.tier === 'vision' || !req.messages.some(hasImage), {
    message: 'Image parts are only allowed for the vision tier',
    path: ['messages'],
  });
export type GenerateRequest = z.infer<typeof generateRequestSchema>;

function hasImage(message: ProxyMessage): boolean {
  return typeof message.content !== 'string' && message.content.some((p) => p.type === 'image');
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface GenerateResponse {
  output: unknown;
  usage: TokenUsage;
}

/**
 * SSE events of a streamed generate call:
 * `partial` (data: partial output JSON), then exactly one `result` (data: GenerateResponse)
 * or `error` (data: ErrorResponse).
 */
export type GenerateStreamEvent = 'partial' | 'result' | 'error';

export const embedRequestSchema = z.strictObject({
  values: z.array(z.string().min(1).max(MAX_EMBED_CHARS)).min(1).max(MAX_EMBED_VALUES),
});
export type EmbedRequest = z.infer<typeof embedRequestSchema>;

export interface EmbedResponse {
  embeddings: number[][];
  usage: { tokens: number };
}

/** Text to say out loud with the neural voice (voice and style are the proxy's choice). */
export const speechRequestSchema = z.strictObject({
  text: z.string().trim().min(1).max(MAX_SPEECH_CHARS),
});
export type SpeechRequest = z.infer<typeof speechRequestSchema>;

export interface SpeechResponse {
  /** The audio file, base64 encoded. */
  audio: string;
  /** IANA media type of `audio`, e.g. audio/wav or audio/mpeg. */
  mediaType: string;
}

export interface QuotaResponse {
  /** UTC day the counter belongs to, YYYY-MM-DD. */
  day: string;
  usedTokens: number;
  limitTokens: number;
  remainingTokens: number;
  /** ISO timestamp of the next reset (UTC midnight). */
  resetsAt: string;
}

export type ProxyErrorCode =
  | 'bad_request'
  | 'unauthorized'
  | 'invalid_invitation'
  | 'invitation_exhausted'
  | 'rate_limited'
  | 'quota_exceeded'
  | 'invalid_model_output'
  | 'upstream_error'
  | 'internal_error';

export interface ErrorResponse {
  error: ProxyErrorCode;
  message?: string;
}
