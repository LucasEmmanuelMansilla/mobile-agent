import { describe, expect, it } from 'vitest';

import type { Decision, Plan } from '../domain/types';
import type { AgentState, RunContext } from '../engine/types';
import { snapshot } from '../testing/snapshot-builder';
import { overlayViewOf } from './overlay-view';

const plan: Plan = { subGoals: [{ description: 'Abrir Display', doneWhen: 'Display visible' }] };
const ctx = (over: Partial<RunContext> = {}): RunContext => ({
  goal: 'Activá el modo oscuro',
  plan,
  subGoalIndex: 0,
  steps: 3,
  replans: 0,
  memory: {},
  pauseRequested: false,
  history: [],
  ...over,
});
const screen = snapshot('com.android.settings', []);
const tap: Decision = {
  thought: 'Toco Display',
  action: { kind: 'tap', target: { index: 7 } },
  expectation: {},
  irreversible: false,
};

describe('overlayViewOf', () => {
  it('shows planning without steps', () => {
    expect(overlayViewOf({ phase: 'planning', goal: 'x' }, 40)).toEqual({
      phase: 'planning',
      step: 0,
      maxSteps: 40,
    });
  });

  it('highlights the target and shows the thought while acting', () => {
    const acting: AgentState = { phase: 'acting', snapshot: screen, decision: tap, ...ctx() };
    expect(overlayViewOf(acting, 40)).toEqual({
      phase: 'acting',
      thought: 'Toco Display',
      targetIndex: 7,
      step: 3,
      maxSteps: 40,
    });
  });

  it('highlights the target while waiting for confirmation', () => {
    const waiting: AgentState = {
      phase: 'awaitingConfirmation',
      snapshot: screen,
      decision: tap,
      ...ctx(),
    };
    expect(overlayViewOf(waiting, 40).targetIndex).toBe(7);
  });

  it('does not highlight actions without a target (back, launchApp, scroll without target)', () => {
    for (const action of [
      { kind: 'back' },
      { kind: 'launchApp', packageName: 'com.whatsapp' },
      { kind: 'scroll', direction: 'down' },
    ] as Decision['action'][]) {
      const acting: AgentState = {
        phase: 'acting',
        snapshot: screen,
        decision: { ...tap, action },
        ...ctx(),
      };
      expect(overlayViewOf(acting, 40).targetIndex).toBeUndefined();
    }
  });

  it('never highlights in phases where nothing is about to be touched', () => {
    const verifying: AgentState = { phase: 'verifying', before: screen, decision: tap, ...ctx() };
    expect(overlayViewOf(verifying, 40)).toEqual({ phase: 'verifying', step: 3, maxSteps: 40 });
  });

  it('carries the final summary or reason', () => {
    expect(overlayViewOf({ phase: 'done', summary: 'Listo' }, 40)).toEqual({
      phase: 'done',
      detail: 'Listo',
      step: 0,
      maxSteps: 40,
    });
    expect(overlayViewOf({ phase: 'failed', reason: 'NoEffect' }, 40).detail).toBe('NoEffect');
    expect(overlayViewOf({ phase: 'aborted' }, 40)).toEqual({
      phase: 'aborted',
      step: 0,
      maxSteps: 40,
    });
  });
});
