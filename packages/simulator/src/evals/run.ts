/**
 * Evals: runs the real LLM reasoner (through the Baqueano proxy) against the simulated phone and
 * prints success rate, decisions, LLM calls, time and tokens per task.
 *
 *   BAQUEANO_INVITE=BAQ-XXXX-XXXX-XXXX pnpm --filter @baqueano/simulator eval
 *
 * Env: BAQUEANO_INVITE (single-use invitation, required), BAQUEANO_PROXY_URL (default: production),
 * EVAL_RUNS (runs per task, default 3), EVAL_TASKS (comma-separated task ids, default: all).
 * Costs real tokens: models are whatever the proxy's tiers point to.
 */
import { LlmReasoner, ProxyClient } from '@baqueano/core';

import { countCalls, type EvalResult, formatTable, summarize } from './metrics';
import { EVAL_TASKS, runTask } from './tasks';

const invite = process.env.BAQUEANO_INVITE;
if (!invite) throw new Error('Set BAQUEANO_INVITE to a single-use invitation code');
const baseUrl = process.env.BAQUEANO_PROXY_URL ?? 'https://baqueano-proxy.vercel.app';
const runs = Number(process.env.EVAL_RUNS ?? 3);
const only = process.env.EVAL_TASKS?.split(',').map((id) => id.trim());
const tasks = only ? EVAL_TASKS.filter((t) => only.includes(t.id)) : EVAL_TASKS;

let token: string | null = null;
const client = new ProxyClient({
  baseUrl,
  fetch: (url, init) => fetch(url, init),
  getToken: () => Promise.resolve(token),
});
token = (await client.redeem(invite)).token;

const usedTokens = async () => (await client.quota()).usedTokens;

const results: EvalResult[] = [];
for (const task of tasks) {
  for (let i = 1; i <= runs; i++) {
    const counted = countCalls(client);
    const before = await usedTokens();
    const started = Date.now();
    const run = await runTask(task, new LlmReasoner(counted.llm));
    const ms = Date.now() - started;
    const tokens = (await usedTokens()) - before;
    results.push({
      task: task.id,
      success: run.success,
      phase: run.phase,
      decisions: run.decisions,
      llmCalls: counted.calls(),
      ms,
      tokens,
    });
    console.error(
      `${task.id} #${i}: ${run.success ? 'ok' : 'FAIL'} (${run.phase}, ${run.decisions} decisions)` +
        (run.reason ? ` — ${run.reason}` : ''),
    );
  }
}

console.log(`\n${formatTable(summarize(results))}`);
