/** Building blocks for scripted scenarios: decisions that find nodes the way the model does. */
import type { Decision, DecisionRequest, Expectation } from '@baqueano/core';

import type { ScriptedDecision } from '../scripted-reasoner';

export const base = (over: Partial<Decision> & Pick<Decision, 'action'>): Decision => ({
  thought: '',
  expectation: {},
  irreversible: false,
  ...over,
});

/** Scripted brain step that reads the rendered context to find the node by its label. */
export const tapLabel =
  (label: string, expectation: Expectation, onDecide?: () => void): ScriptedDecision =>
  (request: DecisionRequest) => {
    // Like the model is told to: target the row, not the scrollable list that contains it.
    const line = request.context
      .split('\n')
      .find((l) => /^\[\d+\]/.test(l) && l.includes(label) && !l.includes('scrollable'));
    const index = Number(line?.match(/^\[(\d+)\]/)?.[1]);
    if (!index) throw new Error(`"${label}" not in context:\n${request.context}`);
    onDecide?.();
    return base({
      thought: `Toco "${label}"`,
      action: { kind: 'tap', target: { index } },
      expectation,
    });
  };

/** The [n] of the first interactive line whose label contains `label` (not a scrollable list). */
export function indexOf(request: DecisionRequest, label: string): number {
  const line = request.context
    .split('\n')
    .find((l) => /^\[\d+\]/.test(l) && l.includes(label) && !l.includes('scrollable'));
  const index = Number(line?.match(/^\[(\d+)\]/)?.[1]);
  if (!index) throw new Error(`"${label}" not in context:\n${request.context}`);
  return index;
}

/** Types `text` into the field found by its label or placeholder. */
export const typeInto =
  (label: string, text: string, expectation: Expectation = {}): ScriptedDecision =>
  (request: DecisionRequest) =>
    base({
      thought: `Escribo "${text}"`,
      action: { kind: 'type', target: { index: indexOf(request, label) }, text, submit: false },
      expectation,
    });

export const complete = (summary: string): Decision =>
  base({ action: { kind: 'completeSubGoal', summary } });
