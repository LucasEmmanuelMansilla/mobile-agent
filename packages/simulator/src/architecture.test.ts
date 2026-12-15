/**
 * Architecture fitness tests for @baqueano/core (run here because they need Node's fs).
 * The core must stay pure TypeScript: no platform imports and no JS timers, which freeze while
 * the app is in background (spike 02). Time goes through the ClockPort.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const CORE_SRC = fileURLToPath(new URL('../../core/src', import.meta.url));

function productionFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'testing' ? [] : productionFiles(path);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [path] : [];
  });
}

const violations = (pattern: RegExp) =>
  productionFiles(CORE_SRC)
    .filter((file) => pattern.test(readFileSync(file, 'utf8')))
    .map((file) => relative(CORE_SRC, file));

describe('@baqueano/core architecture', () => {
  it('scans a non-trivial number of source files', () => {
    expect(productionFiles(CORE_SRC).length).toBeGreaterThan(5);
  });

  it('never uses JS timers (use the ClockPort)', () => {
    expect(violations(/\b(setTimeout|setInterval|setImmediate)\s*\(/)).toEqual([]);
  });

  it('does not import React Native, Expo or Node built-ins', () => {
    expect(violations(/from\s+['"](react-native|expo[\w/-]*|node:[\w/]+)['"]/)).toEqual([]);
  });
});
