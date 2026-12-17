import type {
  EmbedRequest,
  ProxyErrorCode,
  QuotaResponse,
  SpeechResponse,
  RedeemResponse,
} from '@baqueano/protocol';

import type { LlmPort, LlmRequest } from '../ports/types';

/** The slice of `fetch` the client needs; inject the platform's (expo/fetch in the app). */
export type HttpFetch = (
  url: string,
  init: { method: 'GET' | 'POST'; headers: Record<string, string>; body?: string },
) => Promise<{ status: number; json(): Promise<unknown> }>;

export type ClientErrorCode =
  ProxyErrorCode | 'network_error' | 'not_signed_in' | 'invalid_response';

export class ProxyError extends Error {
  readonly code: ClientErrorCode;
  readonly status: number | undefined;

  constructor(code: ClientErrorCode, status?: number, detail?: string) {
    super(
      `Proxy error: ${code}${status === undefined ? '' : ` (${status})`}${detail ? `: ${detail}` : ''}`,
    );
    this.name = 'ProxyError';
    this.code = code;
    this.status = status;
  }
}

export type ProxyClientOptions = {
  baseUrl: string;
  fetch: HttpFetch;
  /** Device token from `redeem`, kept in secure storage by the app; null when not signed in. */
  getToken: () => Promise<string | null>;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** HTTP client for the Baqueano proxy (API v1). Implements LlmPort for the reasoner. */
export class ProxyClient implements LlmPort {
  readonly #baseUrl: string;
  readonly #fetch: HttpFetch;
  readonly #getToken: () => Promise<string | null>;

  constructor(options: ProxyClientOptions) {
    this.#baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.#fetch = options.fetch;
    this.#getToken = options.getToken;
  }

  async redeem(code: string): Promise<RedeemResponse> {
    const body = await this.#request('POST', '/v1/auth/redeem', { code }, false);
    if (typeof body.token !== 'string' || typeof body.deviceId !== 'string') {
      throw new ProxyError('invalid_response', 200, 'missing token');
    }
    return { token: body.token, deviceId: body.deviceId };
  }

  async generate(request: LlmRequest): Promise<unknown> {
    const body = await this.#request('POST', '/v1/generate', { ...request, stream: false });
    if (!('output' in body)) throw new ProxyError('invalid_response', 200, 'missing output');
    return body.output;
  }

  async embed(values: EmbedRequest['values']): Promise<number[][]> {
    const body = await this.#request('POST', '/v1/embed', { values });
    if (!Array.isArray(body.embeddings)) {
      throw new ProxyError('invalid_response', 200, 'missing embeddings');
    }
    return body.embeddings as number[][];
  }

  /** Baqueano's neural voice: the proxy turns `text` into an audio file. */
  async speech(text: string): Promise<SpeechResponse> {
    const body = await this.#request('POST', '/v1/speech', { text });
    if (typeof body.audio !== 'string' || typeof body.mediaType !== 'string') {
      throw new ProxyError('invalid_response', 200, 'missing audio');
    }
    return { audio: body.audio, mediaType: body.mediaType };
  }

  async quota(): Promise<QuotaResponse> {
    const body = await this.#request('GET', '/v1/quota');
    if (typeof body.remainingTokens !== 'number') {
      throw new ProxyError('invalid_response', 200, 'missing quota');
    }
    return body as unknown as QuotaResponse;
  }

  async #request(
    method: 'GET' | 'POST',
    path: string,
    payload?: unknown,
    authenticated = true,
  ): Promise<Record<string, unknown>> {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (authenticated) {
      const token = await this.#getToken();
      if (token === null) throw new ProxyError('not_signed_in');
      headers.authorization = `Bearer ${token}`;
    }

    let response: Awaited<ReturnType<HttpFetch>>;
    try {
      response = await this.#fetch(`${this.#baseUrl}${path}`, {
        method,
        headers,
        ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
      });
    } catch (error) {
      throw new ProxyError(
        'network_error',
        undefined,
        error instanceof Error ? error.message : String(error),
      );
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new ProxyError('invalid_response', response.status, 'body is not JSON');
    }

    if (response.status >= 200 && response.status < 300 && isObject(body)) return body;
    if (isObject(body) && typeof body.error === 'string') {
      throw new ProxyError(body.error as ProxyErrorCode, response.status);
    }
    throw new ProxyError('invalid_response', response.status);
  }
}
