import { APICallError, RetryError } from 'ai';
import { describe, expect, it } from 'vitest';

import { errorMetadata } from './errors';

const SECRET = 'the user asked to message Juan about the surgery';

function apiError(statusCode: number, body: string) {
  return new APICallError({
    message: `Gateway said: ${SECRET}`,
    url: 'https://ai-gateway.vercel.sh/v1/ai/language-model',
    requestBodyValues: { prompt: SECRET },
    statusCode,
    responseBody: body,
    isRetryable: statusCode >= 500 || statusCode === 429,
  });
}

describe('errorMetadata', () => {
  it('keeps the class and HTTP status of a provider error', () => {
    expect(errorMetadata(apiError(503, '{}'))).toEqual({
      name: 'AI_APICallError',
      statusCode: 503,
    });
    // A body that is not JSON (an HTML error page) simply has no type.
    expect(errorMetadata(apiError(502, '<html>Bad gateway</html>'))).toEqual({
      name: 'AI_APICallError',
      statusCode: 502,
    });
  });

  it('adds the gateway error type when the response body carries one', () => {
    const body = JSON.stringify({ error: { message: SECRET, type: 'rate_limit_exceeded' } });
    expect(errorMetadata(apiError(429, body))).toEqual({
      name: 'AI_APICallError',
      statusCode: 429,
      type: 'rate_limit_exceeded',
    });
  });

  it('explains a retry error by its last attempt', () => {
    const retry = new RetryError({
      message: `Failed after 3 attempts. Last error: ${SECRET}`,
      reason: 'maxRetriesExceeded',
      errors: [apiError(429, '{}'), apiError(429, '{}'), apiError(503, '{}')],
    });
    expect(errorMetadata(retry)).toEqual({
      name: 'AI_RetryError',
      reason: 'maxRetriesExceeded',
      attempts: 3,
      lastError: { name: 'AI_APICallError', statusCode: 503 },
    });
  });

  it('never includes messages, prompts or response bodies', () => {
    const retry = new RetryError({
      message: SECRET,
      reason: 'maxRetriesExceeded',
      errors: [apiError(429, JSON.stringify({ error: { message: SECRET, type: 't' } }))],
    });
    expect(JSON.stringify(errorMetadata(retry))).not.toContain('Juan');
  });

  it('describes values that are not errors by their type only', () => {
    expect(errorMetadata('boom')).toEqual({ name: 'string' });
    expect(errorMetadata(new TypeError(SECRET))).toEqual({ name: 'TypeError' });
  });
});
