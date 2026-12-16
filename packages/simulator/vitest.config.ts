import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // run.ts is the eval entry point: it talks to the real proxy.
      exclude: ['src/**/*.test.ts', 'src/index.ts', 'src/evals/run.ts'],
      thresholds: { lines: 90, branches: 90, functions: 90, statements: 90 },
    },
  },
});
