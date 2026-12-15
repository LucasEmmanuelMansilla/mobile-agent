/** Text normalization shared by the context builder and the verifier. */

// Template placeholders leaked by some apps (Mercado Libre: "$[space]55.155[decimals]").
const PLACEHOLDER = /\[[a-z_]+\]/g;
// Zero-width and BOM characters (U+200B–U+200D, U+2060, U+FEFF).
const INVISIBLE = /[\u200B-\u200D\u2060\uFEFF]/g;

/** Strips template placeholders and invisible characters, and collapses whitespace. */
export function normalizeText(value: string | undefined): string {
  if (!value) return '';
  return value.replace(PLACEHOLDER, ' ').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
}
