import { type ClockPort, type LlmPort, ProxyError } from '@baqueano/core';

/** Virtual time that never blocks: a real model may ask to `wait`, and evals must not hang. */
export class InstantClock implements ClockPort {
  private time = 0;

  now(): number {
    return this.time;
  }

  sleep(ms: number): Promise<void> {
    this.time += ms;
    return Promise.resolve();
  }
}

/** Wraps an LlmPort to count calls (plans, decisions and their retries). */
export function countCalls(inner: LlmPort): { llm: LlmPort; calls: () => number } {
  let calls = 0;
  return {
    llm: {
      generate: (request) => {
        calls += 1;
        return inner.generate(request);
      },
    },
    calls: () => calls,
  };
}

export type EvalResult = {
  task: string;
  success: boolean;
  /** Final phase of the run (done, failed, aborted). */
  phase: string;
  /** Decisions the reasoner took. */
  decisions: number;
  llmCalls: number;
  ms: number;
  /** Tokens charged by the proxy for the run, when known. */
  tokens?: number;
};

export type TaskSummary = {
  task: string;
  runs: number;
  successRate: number;
  avgDecisions: number;
  avgLlmCalls: number;
  avgSeconds: number;
  avgTokens?: number;
};

const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

export function summarize(results: EvalResult[]): TaskSummary[] {
  const byTask = new Map<string, EvalResult[]>();
  for (const result of results)
    byTask.set(result.task, [...(byTask.get(result.task) ?? []), result]);

  return [...byTask].map(([task, runs]) => {
    const summary: TaskSummary = {
      task,
      runs: runs.length,
      successRate: runs.filter((r) => r.success).length / runs.length,
      avgDecisions: average(runs.map((r) => r.decisions)),
      avgLlmCalls: average(runs.map((r) => r.llmCalls)),
      avgSeconds: average(runs.map((r) => r.ms)) / 1000,
    };
    const tokens = runs.flatMap((r) => (r.tokens === undefined ? [] : [r.tokens]));
    if (tokens.length > 0) summary.avgTokens = average(tokens);
    return summary;
  });
}

export function formatTable(summaries: TaskSummary[]): string {
  const header = ['task', 'success', 'decisions', 'llm calls', 'seconds', 'tokens'];
  const rows = summaries.map((s) => [
    s.task,
    `${Math.round(s.successRate * 100)}%`,
    s.avgDecisions.toFixed(1),
    s.avgLlmCalls.toFixed(1),
    s.avgSeconds.toFixed(1),
    s.avgTokens === undefined ? '-' : String(Math.round(s.avgTokens)),
  ]);
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]?.length ?? 0)));
  return [header, ...rows]
    .map((cells) =>
      cells
        .map((cell, i) => cell.padEnd(widths[i] ?? 0))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}

/** The proxy's per-device limit is per minute: waiting a bit over one always clears it. */
const RATE_LIMIT_WAIT_MS = 61_000;

/**
 * Evals send requests faster than a person would and hit the proxy's per-minute limit: wait it
 * out and try again instead of counting it as the agent failing.
 */
export async function retryOnRateLimit<T>(
  call: () => Promise<T>,
  sleep: (ms: number) => Promise<void>,
): Promise<T> {
  for (;;) {
    try {
      return await call();
    } catch (error) {
      if (!(error instanceof ProxyError && error.code === 'rate_limited')) throw error;
      await sleep(RATE_LIMIT_WAIT_MS);
    }
  }
}
