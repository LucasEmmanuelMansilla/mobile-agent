import { type LlmPort, ProxyError } from '@baqueano/core';
import { describe, expect, it } from 'vitest';

import {
  countCalls,
  type EvalResult,
  formatTable,
  InstantClock,
  retryOnRateLimit,
  summarize,
} from './metrics';

describe('InstantClock', () => {
  it('never blocks: sleeping just moves virtual time forward', async () => {
    const clock = new InstantClock();
    await clock.sleep(1500);
    await clock.sleep(500);
    expect(clock.now()).toBe(2000);
  });
});

describe('countCalls', () => {
  it('counts every generate call and passes the answer through', async () => {
    const inner: LlmPort = { generate: () => Promise.resolve({ ok: 1 }) };
    const counted = countCalls(inner);
    const request = {
      tier: 'fast' as const,
      system: '',
      messages: [],
      schema: { type: 'object' as const },
    };
    expect(await counted.llm.generate(request)).toEqual({ ok: 1 });
    await counted.llm.generate(request);
    expect(counted.calls()).toBe(2);
  });
});

const result = (over: Partial<EvalResult>): EvalResult => ({
  task: 'navigate-display',
  success: true,
  phase: 'done',
  decisions: 3,
  llmCalls: 4,
  ms: 6000,
  ...over,
});

describe('summarize', () => {
  it('aggregates runs per task, in the order tasks first appear', () => {
    const summaries = summarize([
      result({ tokens: 1000 }),
      result({
        success: false,
        phase: 'failed',
        decisions: 5,
        llmCalls: 6,
        ms: 10_000,
        tokens: 2000,
      }),
      result({ task: 'dark-mode-on', decisions: 5, llmCalls: 6, ms: 9000 }),
    ]);
    expect(summaries).toEqual([
      {
        task: 'navigate-display',
        runs: 2,
        successRate: 0.5,
        avgDecisions: 4,
        avgLlmCalls: 5,
        avgSeconds: 8,
        avgTokens: 1500,
      },
      {
        task: 'dark-mode-on',
        runs: 1,
        successRate: 1,
        avgDecisions: 5,
        avgLlmCalls: 6,
        avgSeconds: 9,
      },
    ]);
  });
});

describe('formatTable', () => {
  it('renders one aligned row per task with readable numbers', () => {
    const table = formatTable(
      summarize([result({ tokens: 1234 }), result({ task: 'dark-mode-on', success: false })]),
    );
    const lines = table.split('\n');
    expect(lines[0]).toMatch(/^task\s+success\s+decisions\s+llm calls\s+seconds\s+tokens$/);
    expect(lines[1]).toMatch(/^navigate-display\s+100%\s+3\.0\s+4\.0\s+6\.0\s+1234$/);
    expect(lines[2]).toMatch(/^dark-mode-on\s+0%\s+3\.0\s+4\.0\s+6\.0\s+-$/);
  });
});

describe('retryOnRateLimit', () => {
  it('waits and tries again while the proxy says rate_limited, then gives the result', async () => {
    const waits: number[] = [];
    let calls = 0;
    const result = await retryOnRateLimit(
      () => {
        calls += 1;
        if (calls < 3) return Promise.reject(new ProxyError('rate_limited', 429));
        return Promise.resolve('ok');
      },
      (ms) => {
        waits.push(ms);
        return Promise.resolve();
      },
    );
    expect(result).toBe('ok');
    expect(waits).toEqual([61_000, 61_000]);
  });

  it('lets any other error through', async () => {
    const boom = retryOnRateLimit(
      () => Promise.reject(new Error('boom')),
      () => Promise.resolve(),
    );
    await expect(boom).rejects.toThrow('boom');
  });
});
