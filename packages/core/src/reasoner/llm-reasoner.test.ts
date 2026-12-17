import { describe, expect, it } from 'vitest';

import type { LlmPort, LlmRequest } from '../ports/types';
import { LlmReasoner } from './llm-reasoner';
import { decisionJsonSchema, planJsonSchema } from './wire';

/** Fake LLM that answers from a queue and records every request. */
function fakeLlm(...answers: (unknown | Error)[]) {
  const requests: LlmRequest[] = [];
  const llm: LlmPort = {
    generate(request) {
      requests.push(request);
      const next = answers.shift();
      return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
    },
  };
  return { llm, requests };
}

const PLAN = { subGoals: [{ description: 'Abrir Ajustes', doneWhen: 'Se ve Ajustes' }] };
const DECISION = {
  screen: 'Ajustes',
  thought: 'Toco Pantalla',
  action: {
    kind: 'tap',
    target: 26,
    text: null,
    submit: null,
    direction: null,
    packageName: null,
    ms: null,
    key: null,
    value: null,
    note: null,
    level: null,
  },
  expectation: { inApp: null, screenChanges: true, textAppears: null, textDisappears: null },
  irreversible: false,
};
const DECISION_REQUEST = {
  goal: 'g',
  subGoal: { description: 's', doneWhen: 'd' },
  context: 'app: x',
  memory: {},
  history: [],
};

describe('LlmReasoner.plan', () => {
  it('asks the smart tier with the plan schema and returns the plan', async () => {
    const { llm, requests } = fakeLlm(PLAN);
    const plan = await new LlmReasoner(llm).plan({
      goal: 'Entrá a Pantalla',
      context: 'app: x',
      memory: {},
      history: [],
    });

    expect(plan).toEqual(PLAN);
    expect(requests[0]?.tier).toBe('smart');
    expect(requests[0]?.schema).toBe(planJsonSchema);
    expect(JSON.stringify(requests[0]?.messages)).toContain('Entrá a Pantalla');
  });
});

describe('LlmReasoner.decide', () => {
  it('uses the configured tier and the decision schema', async () => {
    const { llm, requests } = fakeLlm(DECISION);
    const decision = await new LlmReasoner(llm, { decideTier: 'fast' }).decide(DECISION_REQUEST);

    expect(decision.action).toEqual({ kind: 'tap', target: { index: 26 } });
    expect(requests[0]?.tier).toBe('fast');
    expect(requests[0]?.schema).toBe(decisionJsonSchema);
  });

  it('retries once, telling the model what was wrong with its answer', async () => {
    const invalid = { ...DECISION, action: { ...DECISION.action, target: null } };
    const { llm, requests } = fakeLlm(invalid, DECISION);

    const decision = await new LlmReasoner(llm).decide(DECISION_REQUEST);

    expect(decision.action.kind).toBe('tap');
    expect(requests).toHaveLength(2);
    const retry = requests[1]?.messages ?? [];
    expect(retry[1]).toEqual({ role: 'assistant', content: JSON.stringify(invalid) });
    expect(retry[2]?.role).toBe('user');
    expect(JSON.stringify(retry[2])).toMatch(/target is required for tap/);
  });

  it('gives up after the retry with a descriptive error', async () => {
    const { llm } = fakeLlm({ nope: 1 }, { nope: 2 });
    await expect(new LlmReasoner(llm).decide(DECISION_REQUEST)).rejects.toThrow(
      /invalid decision after 2 attempts/i,
    );
  });

  it('does not retry transport errors', async () => {
    const { llm, requests } = fakeLlm(new Error('quota_exceeded'));
    await expect(new LlmReasoner(llm).decide(DECISION_REQUEST)).rejects.toThrow('quota_exceeded');
    expect(requests).toHaveLength(1);
  });
});
