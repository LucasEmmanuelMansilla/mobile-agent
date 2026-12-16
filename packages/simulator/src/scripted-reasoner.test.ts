import type { Decision, DecisionRequest, Plan } from '@baqueano/core';
import { describe, expect, it } from 'vitest';

import { ScriptedConfirmation, ScriptedReasoner } from './scripted-reasoner';

const plan: Plan = { subGoals: [{ description: 'Abrir Display', doneWhen: 'Display visible' }] };
const tap: Decision = {
  thought: 'Toco Display',
  action: { kind: 'tap', target: { index: 1 } },
  expectation: { screenChanges: true },
  irreversible: false,
};
const request: DecisionRequest = {
  goal: 'Activá el modo oscuro',
  subGoal: plan.subGoals[0] ?? { description: '', doneWhen: '' },
  context: 'app: com.android.settings',
  memory: {},
  history: [],
};
const planRequest = (goal: string) => ({ goal, context: 'app: x', memory: {}, history: [] });

describe('ScriptedReasoner', () => {
  it('returns scripted plans and decisions in order and records the requests', async () => {
    const reasoner = new ScriptedReasoner({ plans: [plan], decisions: [tap] });
    expect(await reasoner.plan(planRequest('Activá el modo oscuro'))).toBe(plan);
    expect(await reasoner.decide(request)).toBe(tap);
    expect(reasoner.planRequests).toEqual([planRequest('Activá el modo oscuro')]);
    expect(reasoner.decisionRequests).toEqual([request]);
  });

  it('lets a scripted decision react to the request (e.g. read the context)', async () => {
    const reasoner = new ScriptedReasoner({
      plans: [],
      decisions: [(req) => ({ ...tap, thought: `Veo: ${req.context}` })],
    });
    expect((await reasoner.decide(request)).thought).toBe('Veo: app: com.android.settings');
  });

  it('fails loudly when the script runs out', async () => {
    const reasoner = new ScriptedReasoner({ plans: [], decisions: [] });
    await expect(reasoner.plan(planRequest('x'))).rejects.toThrow(
      'ScriptedReasoner: no plan left for "x"',
    );
    await expect(reasoner.decide(request)).rejects.toThrow(
      'ScriptedReasoner: no decision left for sub-goal "Abrir Display"',
    );
  });
});

describe('ScriptedConfirmation', () => {
  it('answers in order, falls back to the default and records what was asked', async () => {
    const confirmation = new ScriptedConfirmation({ answers: [false], otherwise: true });
    expect(await confirmation.confirm(tap, ['irreversible action: "Enviar"'])).toBe(false);
    expect(await confirmation.confirm(tap, [])).toBe(true);
    expect(confirmation.asked).toEqual([
      { decision: tap, reasons: ['irreversible action: "Enviar"'] },
      { decision: tap, reasons: [] },
    ]);
  });

  it('can always answer the same (auto-confirm or auto-reject)', async () => {
    expect(await new ScriptedConfirmation({ otherwise: false }).confirm(tap, [])).toBe(false);
  });
});
