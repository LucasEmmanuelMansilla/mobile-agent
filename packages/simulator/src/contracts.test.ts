/**
 * Cross-language contracts: the JSON Schemas exported by @baqueano/protocol are committed as
 * files so the Kotlin producer's tests can validate against exactly the same contract.
 *
 * If this fails after changing a schema, regenerate with:
 *   WRITE_CONTRACTS=1 pnpm --filter @baqueano/simulator test
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { uiSnapshotJsonSchema } from '@baqueano/protocol';
import { format } from 'prettier';
import { describe, expect, it } from 'vitest';

const CONTRACTS = [
  {
    name: 'UiSnapshot',
    file: fileURLToPath(new URL('../../protocol/schema/ui-snapshot.schema.json', import.meta.url)),
    schema: uiSnapshotJsonSchema,
  },
];

describe('committed JSON Schema contracts', () => {
  for (const { name, file, schema } of CONTRACTS) {
    it(`${name} schema file is up to date`, async () => {
      // Formatted exactly like the repo's Prettier would, so `pnpm lint` stays clean.
      const expected = await format(JSON.stringify(schema), { parser: 'json' });
      if (process.env.WRITE_CONTRACTS) {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, expected);
      }
      expect(existsSync(file), `${file} is missing`).toBe(true);
      expect(readFileSync(file, 'utf8')).toBe(expected);
    });
  }
});
