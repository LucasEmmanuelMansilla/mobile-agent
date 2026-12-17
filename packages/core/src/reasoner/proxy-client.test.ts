import { describe, expect, it } from 'vitest';

import { type HttpFetch, ProxyClient, ProxyError } from './proxy-client';

type Call = { url: string; method: string; headers: Record<string, string>; body?: unknown };

function fakeFetch(...responses: ({ status: number; body: unknown } | Error)[]) {
  const calls: Call[] = [];
  const fetch: HttpFetch = (url, init) => {
    calls.push({
      url,
      method: init.method,
      headers: init.headers,
      ...(init.body === undefined ? {} : { body: JSON.parse(init.body) }),
    });
    const next = responses.shift() ?? new Error('no more responses');
    if (next instanceof Error) return Promise.reject(next);
    return Promise.resolve({ status: next.status, json: () => Promise.resolve(next.body) });
  };
  return { fetch, calls };
}

const BASE = 'https://proxy.test';

function client(fetch: HttpFetch, token: string | null = 'tok') {
  return new ProxyClient({ baseUrl: `${BASE}/`, fetch, getToken: () => Promise.resolve(token) });
}

const llmRequest = {
  tier: 'smart' as const,
  system: 'sys',
  messages: [{ role: 'user' as const, content: 'hola' }],
  schema: { type: 'object' as const },
};

describe('ProxyClient.redeem', () => {
  it('exchanges an invitation code without a token', async () => {
    const { fetch, calls } = fakeFetch({ status: 200, body: { token: 't', deviceId: 'dev_1' } });
    const result = await client(fetch, null).redeem('BAQ-1');
    expect(result).toEqual({ token: 't', deviceId: 'dev_1' });
    expect(calls[0]).toEqual({
      url: `${BASE}/v1/auth/redeem`,
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: { code: 'BAQ-1' },
    });
  });

  it('surfaces the proxy error code', async () => {
    const { fetch } = fakeFetch({ status: 403, body: { error: 'invalid_invitation' } });
    const error = await client(fetch)
      .redeem('X')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProxyError);
    expect(error).toMatchObject({ code: 'invalid_invitation', status: 403 });
  });
});

describe('ProxyClient.generate', () => {
  it('sends a non-streaming request with the bearer token and returns the output', async () => {
    const { fetch, calls } = fakeFetch({
      status: 200,
      body: {
        output: { action: 'tap' },
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      },
    });
    expect(await client(fetch).generate(llmRequest)).toEqual({ action: 'tap' });
    expect(calls[0]).toEqual({
      url: `${BASE}/v1/generate`,
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer tok' },
      body: { ...llmRequest, stream: false },
    });
  });

  it('fails fast when the device is not signed in', async () => {
    const { fetch, calls } = fakeFetch();
    await expect(client(fetch, null).generate(llmRequest)).rejects.toMatchObject({
      code: 'not_signed_in',
    });
    expect(calls).toHaveLength(0);
  });

  it.each([
    [429, { error: 'quota_exceeded' }, 'quota_exceeded'],
    [502, { error: 'upstream_error' }, 'upstream_error'],
    [500, 'html error page', 'invalid_response'],
    [200, { nothing: true }, 'invalid_response'],
  ])('maps status %i to %s', async (status, body, code) => {
    const { fetch } = fakeFetch({ status, body });
    await expect(client(fetch).generate(llmRequest)).rejects.toMatchObject({ code });
  });

  it('reports network failures', async () => {
    const { fetch } = fakeFetch(new Error('offline'));
    await expect(client(fetch).generate(llmRequest)).rejects.toMatchObject({
      code: 'network_error',
      message: expect.stringContaining('offline'),
    });
  });

  it('reports bodies that are not JSON', async () => {
    const fetch: HttpFetch = () =>
      Promise.resolve({ status: 200, json: () => Promise.reject(new SyntaxError('bad json')) });
    await expect(client(fetch).generate(llmRequest)).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });
});

describe('ProxyClient.embed and quota', () => {
  it('embeds values', async () => {
    const { fetch, calls } = fakeFetch({
      status: 200,
      body: { embeddings: [[1, 2]], usage: { tokens: 3 } },
    });
    expect(await client(fetch).embed(['hola'])).toEqual([[1, 2]]);
    expect(calls[0]?.body).toEqual({ values: ['hola'] });
  });

  it('reads the daily quota', async () => {
    const quota = {
      day: '2026-12-16',
      usedTokens: 1,
      limitTokens: 10,
      remainingTokens: 9,
      resetsAt: '2026-12-17T00:00:00.000Z',
    };
    const { fetch, calls } = fakeFetch({ status: 200, body: quota });
    expect(await client(fetch).quota()).toEqual(quota);
    expect(calls[0]).toMatchObject({ method: 'GET', url: `${BASE}/v1/quota` });
  });
});

describe('ProxyClient.speech', () => {
  it('asks the proxy to say a text and returns the audio', async () => {
    const audio = { audio: 'UklGRg==', mediaType: 'audio/wav' };
    const { fetch, calls } = fakeFetch({ status: 200, body: audio });
    expect(await client(fetch).speech('Listo, ya abrí WhatsApp.')).toEqual(audio);
    expect(calls[0]).toMatchObject({
      url: `${BASE}/v1/speech`,
      method: 'POST',
      headers: { authorization: 'Bearer tok' },
      body: { text: 'Listo, ya abrí WhatsApp.' },
    });
  });

  it('surfaces a failing voice as a proxy error', async () => {
    const { fetch } = fakeFetch({ status: 502, body: { error: 'upstream_error' } });
    const error = await client(fetch)
      .speech('Hola')
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ code: 'upstream_error', status: 502 });
  });
});
