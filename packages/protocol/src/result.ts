/** Explicit success/failure value used across the domain instead of exceptions. */
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
