import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // upstash-store.ts is covered by its integration test, which needs real credentials.
      exclude: ['src/**/*.test.ts', 'src/index.ts', 'src/store/upstash-store.ts'],
      thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 },
    },
  },
});
