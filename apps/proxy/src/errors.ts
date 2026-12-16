import { APICallError, RetryError } from 'ai';

/**
 * What is safe to log about an upstream failure: the error class, the HTTP status and the
 * gateway's error type. Never messages, prompts or response bodies — provider messages can
 * echo the user's content.
 */
export function errorMetadata(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { name: typeof error };

  if (RetryError.isInstance(error)) {
    return {
      name: error.name,
      reason: error.reason,
      attempts: error.errors.length,
      lastError: errorMetadata(error.lastError),
    };
  }

  const metadata: Record<string, unknown> = { name: error.name };
  const status = (error as { statusCode?: unknown }).statusCode;
  if (typeof status === 'number') metadata.statusCode = status;
  if (APICallError.isInstance(error)) {
    const type = gatewayErrorType(error.responseBody);
    if (type !== undefined) metadata.type = type;
  }
  return metadata;
}

/** `{"error":{"type":"rate_limit_exceeded"}}` → "rate_limit_exceeded". */
function gatewayErrorType(body: string | undefined): string | undefined {
  if (!body) return undefined;
  try {
    const parsed: unknown = JSON.parse(body);
    const type = (parsed as { error?: { type?: unknown } }).error?.type;
    return typeof type === 'string' ? type : undefined;
  } catch {
    return undefined;
  }
}
