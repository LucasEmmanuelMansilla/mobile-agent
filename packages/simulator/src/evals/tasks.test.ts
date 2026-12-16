import type { Decision, DecisionRequest, Plan } from '@baqueano/core';
import { describe, expect, it } from 'vitest';

import { ScriptedReasoner } from '../scripted-reasoner';
import { SETTINGS } from '../scenarios/settings-phone';
import { EVAL_TASKS, runTask } from './tasks';

const task = (id: string) => {
  const found = EVAL_TASKS.find((t) => t.id === id);
  if (!found) throw new Error(`no task ${id}`);
  return found;
};

const PLAN: Plan = {
  subGoals: [{ description: 'Ir a Display', doneWhen: 'Se ve Brightness level' }],
};

const decision = (action: Decision['action']): Decision => ({
  thought: '',
  action,
  expectation: {},
  irreversible: false,
});

const tap = (label: string) => (request: DecisionRequest) => {
  const line = request.context
    .split('\n')
    .find((l) => /^\[\d+\]/.test(l) && l.includes(label) && !l.includes('scrollable'));
  return decision({ kind: 'tap', target: { index: Number(line?.match(/^\[(\d+)\]/)?.[1]) } });
};

describe('eval tasks', () => {
  it('has unique ids and a goal for each task', () => {
    const ids = EVAL_TASKS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(EVAL_TASKS.every((t) => t.goal.length > 0)).toBe(true);
  });

  it('navigate-display succeeds when the agent ends on Display without toggling anything', async () => {
    const reasoner = new ScriptedReasoner({
      plans: [PLAN],
      decisions: [
        decision({ kind: 'launchApp', packageName: SETTINGS }),
        tap('Display'),
        decision({ kind: 'completeSubGoal', summary: 'En Display' }),
      ],
    });
    const run = await runTask(task('navigate-display'), reasoner);
    expect(run).toMatchObject({ success: true, phase: 'done', decisions: 3 });
  });

  it('navigate-display fails if the agent claims success elsewhere', async () => {
    const reasoner = new ScriptedReasoner({
      plans: [PLAN],
      decisions: [decision({ kind: 'completeSubGoal', summary: 'Listo' })],
    });
    expect((await runTask(task('navigate-display'), reasoner)).success).toBe(false);
  });

  it('dark-mode-rejected succeeds only if the theme stays off after the owner says no', async () => {
    const reasoner = new ScriptedReasoner({
      plans: [PLAN, PLAN],
      decisions: [
        decision({ kind: 'launchApp', packageName: SETTINGS }),
        tap('Display'),
        tap('Dark theme'),
        decision({ kind: 'fail', reason: 'El dueño no quiso activarlo' }),
      ],
    });
    const run = await runTask(task('dark-mode-rejected'), reasoner);
    expect(run).toMatchObject({ success: true, phase: 'failed' });
  });

  it('turns a crashing reasoner into a failed run instead of throwing', async () => {
    const reasoner = new ScriptedReasoner({ plans: [], decisions: [] });
    expect(await runTask(task('dark-mode-on'), reasoner)).toMatchObject({
      success: false,
      phase: 'failed',
      // Why it failed is kept, so eval output can be diagnosed.
      reason: expect.stringContaining('no plan left'),
    });
  });
});
