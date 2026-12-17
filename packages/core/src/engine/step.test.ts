import { describe, expect, it } from 'vitest';

import type { AgentAction, Decision, Plan, StepRecord } from '../domain/types';
import { snapshot } from '../testing/snapshot-builder';
import { createStep } from './step';
import type { AgentEvent, AgentState, RunContext } from './types';

const GOAL = 'Activá el modo oscuro';
const plan: Plan = {
  subGoals: [
    { description: 'Abrir Ajustes > Pantalla', doneWhen: 'Se ve la pantalla Display' },
    { description: 'Activar Dark theme', doneWhen: 'El switch Dark theme está activado' },
  ],
};
const screenA = snapshot('com.android.settings', [
  { index: 1, role: 'TextView', text: 'Display', flags: { clickable: true } },
]);
const screenB = snapshot('com.android.settings', [
  { index: 1, role: 'Switch', text: 'Dark theme', flags: { clickable: true, checkable: true } },
]);

const step = createStep({
  policy: { maxSteps: 5, maxReplansPerSubGoal: 2 },
  isIrreversible: (decision) => decision.irreversible,
});

const ctx = (over: Partial<RunContext> = {}): RunContext => ({
  goal: GOAL,
  plan,
  subGoalIndex: 0,
  steps: 0,
  replans: 0,
  memory: {},
  pauseRequested: false,
  history: [],
  ...over,
});

const decide = (action: AgentAction, over: Partial<Decision> = {}): Decision => ({
  thought: 'Toco Display',
  action,
  expectation: { screenChanges: true },
  irreversible: false,
  ...over,
});

const tap = decide({ kind: 'tap', target: { index: 1 } });

/** Feeds events in order and returns the final transition. */
function run(state: AgentState, ...events: AgentEvent[]) {
  let transition = { state, effects: [] as ReturnType<typeof step>['effects'] };
  for (const event of events) transition = step(transition.state, event);
  return transition;
}

describe('engine step: happy path', () => {
  it('idle + GoalSubmitted → planning, looks at the screen first', () => {
    expect(step({ phase: 'idle' }, { type: 'GoalSubmitted', goal: GOAL })).toEqual({
      state: { phase: 'planning', goal: GOAL },
      effects: [{ type: 'CaptureSnapshot' }],
    });
  });

  it('planning + SnapshotCaptured → asks for a plan that starts from the current screen', () => {
    expect(
      step({ phase: 'planning', goal: GOAL }, { type: 'SnapshotCaptured', snapshot: screenA }),
    ).toEqual({
      state: { phase: 'planning', goal: GOAL, snapshot: screenA },
      effects: [{ type: 'RequestPlan', goal: GOAL, snapshot: screenA, memory: {}, history: [] }],
    });
  });

  it('planning + PlanReady → decides the first sub-goal on the screen it planned from', () => {
    expect(
      step({ phase: 'planning', goal: GOAL, snapshot: screenA }, { type: 'PlanReady', plan }),
    ).toEqual({
      state: { phase: 'deciding', snapshot: screenA, ...ctx() },
      effects: [
        {
          type: 'RequestDecision',
          goal: GOAL,
          subGoal: plan.subGoals[0],
          snapshot: screenA,
          memory: {},
          history: [],
        },
      ],
    });
  });

  it('ignores a plan that arrives before the screen was captured', () => {
    const planning: AgentState = { phase: 'planning', goal: GOAL };
    expect(step(planning, { type: 'PlanReady', plan })).toEqual({ state: planning, effects: [] });
  });

  it('an empty plan means there is nothing to do', () => {
    const { state } = step(
      { phase: 'planning', goal: GOAL, snapshot: screenA },
      { type: 'PlanReady', plan: { subGoals: [] } },
    );
    expect(state).toEqual({ phase: 'done', summary: 'Nothing to do' });
  });

  it('observing + SnapshotCaptured → deciding, asks for a decision on the current sub-goal', () => {
    expect(
      step({ phase: 'observing', ...ctx() }, { type: 'SnapshotCaptured', snapshot: screenA }),
    ).toEqual({
      state: { phase: 'deciding', snapshot: screenA, ...ctx() },
      effects: [
        {
          type: 'RequestDecision',
          goal: GOAL,
          subGoal: plan.subGoals[0],
          snapshot: screenA,
          memory: {},
          history: [],
        },
      ],
    });
  });

  it('a reversible device action goes straight to acting and counts a step', () => {
    const { state, effects } = step(
      { phase: 'deciding', snapshot: screenA, ...ctx() },
      { type: 'DecisionMade', decision: tap },
    );
    expect(state).toEqual({
      phase: 'acting',
      snapshot: screenA,
      decision: tap,
      ...ctx({ steps: 1 }),
    });
    expect(effects).toEqual([{ type: 'Act', action: tap.action }]);
  });

  it('after acting it captures the new screen, then asks to verify against the expectation', () => {
    const acting: AgentState = {
      phase: 'acting',
      snapshot: screenA,
      decision: tap,
      ...ctx({ steps: 1 }),
    };
    const afterDispatch = step(acting, { type: 'ActionDispatched', ok: true });
    expect(afterDispatch.state.phase).toBe('verifying');
    expect(afterDispatch.effects).toEqual([{ type: 'CaptureSnapshot' }]);

    const afterCapture = step(afterDispatch.state, { type: 'SnapshotCaptured', snapshot: screenB });
    expect(afterCapture.effects).toEqual([
      { type: 'Verify', before: screenA, after: screenB, expectation: tap.expectation },
    ]);
  });

  it('a system action (volume, settings, apps) is judged by Android, not by the screen', () => {
    const volume = decide(
      { kind: 'setVolume', stream: 'media', level: 60 },
      { thought: 'Pongo el volumen al 60', expectation: { screenChanges: true } },
    );
    const acting: AgentState = { phase: 'acting', snapshot: screenA, decision: volume, ...ctx() };
    const { state, effects } = run(
      acting,
      { type: 'ActionDispatched', ok: true, detail: 'media volume is now 60%' },
      { type: 'SnapshotCaptured', snapshot: screenA },
    );
    // Nothing on screen changes when the volume changes: the expectation does not apply.
    expect(effects).toEqual([{ type: 'Verify', before: screenA, after: screenA, expectation: {} }]);

    const done = step(state, { type: 'Verified', met: true });
    expect(done.state.phase).toBe('deciding');
    const history = 'history' in done.state ? done.state.history : [];
    expect(history.at(-1)).toMatchObject({
      action: volume.action,
      result: 'ok',
      detail: 'media volume is now 60%',
    });
  });

  it('a met expectation records the step and reuses the new screen for the next decision', () => {
    const verifying: AgentState = {
      phase: 'verifying',
      before: screenA,
      after: screenB,
      decision: tap,
      ...ctx({ steps: 1 }),
    };
    // The label is taken from the screen the action was decided on: indices change, labels don't.
    const history: StepRecord[] = [
      { thought: 'Toco Display', action: tap.action, target: 'Display', result: 'ok' },
    ];
    expect(step(verifying, { type: 'Verified', met: true })).toEqual({
      state: { phase: 'deciding', snapshot: screenB, ...ctx({ steps: 1, history }) },
      effects: [
        {
          type: 'RequestDecision',
          goal: GOAL,
          subGoal: plan.subGoals[0],
          snapshot: screenB,
          memory: {},
          history,
        },
      ],
    });
  });

  it('records where the model said it was when it took the step', () => {
    const located = { ...tap, screen: 'Ajustes' };
    const verifying: AgentState = {
      phase: 'verifying',
      before: screenA,
      after: screenB,
      decision: located,
      ...ctx({ steps: 1 }),
    };
    const { state } = step(verifying, { type: 'Verified', met: true });
    expect('history' in state && state.history[0]?.screen).toBe('Ajustes');
  });

  it('keeps only the most recent steps', () => {
    const old = Array.from({ length: 8 }, (_, i) => ({
      thought: `paso ${i}`,
      action: { kind: 'back' } as const,
      result: 'ok' as const,
    }));
    const verifying: AgentState = {
      phase: 'verifying',
      before: screenA,
      after: screenB,
      decision: tap,
      ...ctx({ steps: 1, history: old }),
    };
    const { state } = step(verifying, { type: 'Verified', met: true });
    const history = 'history' in state ? state.history : [];
    expect(history).toHaveLength(8);
    expect(history[0]?.thought).toBe('paso 1');
    expect(history[7]?.thought).toBe('Toco Display');
  });

  it('completing a sub-goal moves to the next one with a fresh screen and replan budget', () => {
    const done = decide({ kind: 'completeSubGoal', summary: 'Estoy en Display' });
    const { state, effects } = step(
      { phase: 'deciding', snapshot: screenB, ...ctx({ steps: 2, replans: 1 }) },
      { type: 'DecisionMade', decision: done },
    );
    expect(state).toEqual({
      phase: 'observing',
      ...ctx({
        subGoalIndex: 1,
        steps: 3,
        replans: 0,
        history: [{ thought: 'Toco Display', action: done.action, result: 'ok' as const }],
      }),
    });
    expect(effects).toEqual([{ type: 'CaptureSnapshot' }]);
  });

  it('completing the last sub-goal finishes the task', () => {
    const done = decide({ kind: 'completeSubGoal', summary: 'Dark theme activado' });
    const { state, effects } = step(
      { phase: 'deciding', snapshot: screenB, ...ctx({ subGoalIndex: 1, steps: 3 }) },
      { type: 'DecisionMade', decision: done },
    );
    expect(state).toEqual({ phase: 'done', summary: 'Dark theme activado' });
    expect(effects).toEqual([]);
  });

  it('runs a whole two-sub-goal task end to end', () => {
    const toggle = decide({ kind: 'tap', target: { index: 1 } }, { thought: 'Activo el switch' });
    const final = run(
      { phase: 'idle' },
      { type: 'GoalSubmitted', goal: GOAL },
      { type: 'SnapshotCaptured', snapshot: screenA },
      { type: 'PlanReady', plan },
      { type: 'DecisionMade', decision: tap },
      { type: 'ActionDispatched', ok: true },
      { type: 'SnapshotCaptured', snapshot: screenB },
      { type: 'Verified', met: true },
      {
        type: 'DecisionMade',
        decision: decide({ kind: 'completeSubGoal', summary: 'En Display' }),
      },
      { type: 'SnapshotCaptured', snapshot: screenB },
      { type: 'DecisionMade', decision: toggle },
      { type: 'ActionDispatched', ok: true },
      { type: 'SnapshotCaptured', snapshot: screenB },
      { type: 'Verified', met: true },
      { type: 'DecisionMade', decision: decide({ kind: 'completeSubGoal', summary: 'Listo' }) },
    );
    expect(final.state).toEqual({ phase: 'done', summary: 'Listo' });
  });
});

describe('engine step: talking with the owner', () => {
  const deciding: AgentState = { phase: 'deciding', snapshot: screenA, ...ctx() };

  it('answer ends the task with the reply, without touching the phone', () => {
    const answer = decide({ kind: 'answer', text: 'Estás en Ajustes. Ves Display y Batería.' });
    expect(step(deciding, { type: 'DecisionMade', decision: answer })).toEqual({
      state: {
        phase: 'done',
        summary: 'Estás en Ajustes. Ves Display y Batería.',
        reply: 'Estás en Ajustes. Ves Display y Batería.',
      },
      effects: [],
    });
  });

  it('say records what was said and keeps deciding on the same screen', () => {
    const say = decide({ kind: 'say', text: 'Encontré dos Juan.' });
    const { state, effects } = step(deciding, { type: 'DecisionMade', decision: say });
    const history: StepRecord[] = [{ thought: 'Toco Display', action: say.action, result: 'ok' }];
    expect(state).toEqual({ phase: 'deciding', snapshot: screenA, ...ctx({ steps: 1, history }) });
    expect(effects).toEqual([
      {
        type: 'RequestDecision',
        goal: GOAL,
        subGoal: plan.subGoals[0],
        snapshot: screenA,
        memory: {},
        history,
      },
    ]);
  });

  it('askUser asks and waits; the answer goes to the history and the agent decides again', () => {
    const ask = decide({ kind: 'askUser', text: '¿A cuál Juan, al del trabajo o a tu primo?' });
    const asking = step(deciding, { type: 'DecisionMade', decision: ask });
    expect(asking).toEqual({
      state: {
        phase: 'askingUser',
        snapshot: screenA,
        decision: ask,
        ...ctx({ steps: 1 }),
      },
      effects: [{ type: 'AskUser', question: '¿A cuál Juan, al del trabajo o a tu primo?' }],
    });

    const answered = step(asking.state, { type: 'UserAnswered', answer: 'al del trabajo' });
    const history: StepRecord[] = [
      { thought: 'Toco Display', action: ask.action, result: 'ok', detail: 'al del trabajo' },
    ];
    expect(answered.state).toEqual({
      phase: 'deciding',
      snapshot: screenA,
      ...ctx({ steps: 1, history }),
    });
    expect(answered.effects[0]).toMatchObject({ type: 'RequestDecision', history });
  });

  it('silence after a question is recorded as no answer', () => {
    const ask = decide({ kind: 'askUser', text: '¿A cuál Juan?' });
    const asking = step(deciding, { type: 'DecisionMade', decision: ask }).state;
    const { state } = step(asking, { type: 'UserAnswered', answer: null });
    expect('history' in state && state.history[0]).toEqual({
      thought: 'Toco Display',
      action: ask.action,
      result: 'unverified',
      detail: 'no answer',
    });
  });

  it('ignores other events while waiting for the answer', () => {
    const ask = decide({ kind: 'askUser', text: '¿?' });
    const asking = step(deciding, { type: 'DecisionMade', decision: ask }).state;
    expect(step(asking, { type: 'Verified', met: true })).toEqual({ state: asking, effects: [] });
  });
});

describe('engine step: bookkeeping actions', () => {
  it('remember stores the value and asks again on the same screen', () => {
    const remember = decide({ kind: 'remember', key: 'precio1', value: '$ 55.155' });
    const { state, effects } = step(
      { phase: 'deciding', snapshot: screenA, ...ctx() },
      { type: 'DecisionMade', decision: remember },
    );
    const history: StepRecord[] = [
      { thought: 'Toco Display', action: remember.action, result: 'ok' },
    ];
    expect(state).toEqual({
      phase: 'deciding',
      snapshot: screenA,
      ...ctx({ steps: 1, memory: { precio1: '$ 55.155' }, history }),
    });
    expect(effects).toEqual([
      {
        type: 'RequestDecision',
        goal: GOAL,
        subGoal: plan.subGoals[0],
        snapshot: screenA,
        memory: { precio1: '$ 55.155' },
        history,
      },
    ]);
  });

  it('fail ends the task with the given reason', () => {
    const fail = decide({ kind: 'fail', reason: 'Keep no está instalada' });
    const { state } = step(
      { phase: 'deciding', snapshot: screenA, ...ctx() },
      { type: 'DecisionMade', decision: fail },
    );
    expect(state).toEqual({ phase: 'failed', reason: 'Keep no está instalada' });
  });
});

describe('engine step: respecting a "no"', () => {
  // screenA has [1] "Display"; the owner already rejected tapping it.
  const rejectedTap: StepRecord = {
    thought: 'Entro a Display',
    action: { kind: 'tap', target: { index: 7 } },
    target: 'Display',
    result: 'rejected',
  };
  const deciding = (history: StepRecord[]): AgentState => ({
    phase: 'deciding',
    snapshot: screenA,
    ...ctx({ history }),
  });

  it('never asks again for an action the owner rejected: it stops and says why', () => {
    // Same element even if its index changed between screens.
    const { state, effects } = step(deciding([rejectedTap]), {
      type: 'DecisionMade',
      decision: tap,
    });
    expect(state).toEqual({ phase: 'failed', reason: 'Owner said no: Entro a Display' });
    expect(effects).toEqual([]);
  });

  it('lets the agent try another way after a "no"', () => {
    const back = decide({ kind: 'back' });
    expect(
      step(deciding([rejectedTap]), { type: 'DecisionMade', decision: back }).state.phase,
    ).toBe('acting');
  });

  it('allows the same field with different text (the "no" corrected the text)', () => {
    const field = snapshot('com.whatsapp', [
      { index: 4, role: 'EditText', hint: 'Mensaje', flags: { editable: true } },
    ]);
    const rejectedText: StepRecord = {
      thought: 'Escribo',
      action: { kind: 'type', target: { index: 4 }, text: 'llego tarde' },
      target: 'Mensaje',
      result: 'rejected',
    };
    const typeAgain = (text: string) => decide({ kind: 'type', target: { index: 4 }, text });
    const state = (text: string) =>
      step(
        { phase: 'deciding', snapshot: field, ...ctx({ history: [rejectedText] }) },
        { type: 'DecisionMade', decision: typeAgain(text) },
      ).state.phase;
    expect(state('llego en 10 minutos')).toBe('acting');
    expect(state('llego tarde')).toBe('failed');
  });

  it('matches app launches by package and ignores steps that were not rejected', () => {
    const open = decide({ kind: 'launchApp', packageName: 'com.whatsapp' });
    const rejectedOpen: StepRecord = {
      thought: 'Abro WhatsApp',
      action: { kind: 'launchApp', packageName: 'com.whatsapp' },
      result: 'rejected',
    };
    expect(
      step(deciding([rejectedOpen]), { type: 'DecisionMade', decision: open }).state.phase,
    ).toBe('failed');
    const okTap = { ...rejectedTap, result: 'ok' as const };
    expect(step(deciding([okTap]), { type: 'DecisionMade', decision: tap }).state.phase).toBe(
      'acting',
    );
  });
});

describe('engine step: safety', () => {
  const send = decide(
    { kind: 'tap', target: { index: 9 } },
    { irreversible: true, thought: 'Envío' },
  );

  it('an irreversible decision asks for confirmation and never acts first', () => {
    const { state, effects } = step(
      { phase: 'deciding', snapshot: screenA, ...ctx() },
      { type: 'DecisionMade', decision: send },
    );
    expect(state).toEqual({
      phase: 'awaitingConfirmation',
      snapshot: screenA,
      decision: send,
      ...ctx({ steps: 1 }),
    });
    expect(effects).toEqual([{ type: 'AskConfirmation', decision: send }]);
  });

  it('the injected guard can escalate a decision the LLM marked as reversible', () => {
    const guarded = createStep({
      policy: { maxSteps: 5, maxReplansPerSubGoal: 2 },
      isIrreversible: () => true,
    });
    const { state } = guarded(
      { phase: 'deciding', snapshot: screenA, ...ctx() },
      { type: 'DecisionMade', decision: tap },
    );
    expect(state.phase).toBe('awaitingConfirmation');
  });

  it('confirmed → acting', () => {
    const waiting: AgentState = {
      phase: 'awaitingConfirmation',
      snapshot: screenA,
      decision: send,
      ...ctx({ steps: 1 }),
    };
    expect(step(waiting, { type: 'Confirmed' })).toEqual({
      state: { phase: 'acting', snapshot: screenA, decision: send, ...ctx({ steps: 1 }) },
      effects: [{ type: 'Act', action: send.action }],
    });
  });

  it('rejected → records the rejection and looks at the screen again before replanning', () => {
    const waiting: AgentState = {
      phase: 'awaitingConfirmation',
      snapshot: screenA,
      decision: send,
      ...ctx({ steps: 1 }),
    };
    const { state, effects } = step(waiting, { type: 'Rejected' });
    // The target [9] is not on screen, so the record has no label.
    const history: StepRecord[] = [{ thought: 'Envío', action: send.action, result: 'rejected' }];
    // The owner may have taken a while: the screen is captured again before planning.
    expect(state).toEqual({
      phase: 'replanning',
      reason: 'User rejected: Envío',
      ...ctx({ steps: 1, replans: 1, history }),
    });
    expect(effects).toEqual([{ type: 'CaptureSnapshot' }]);

    expect(step(state, { type: 'SnapshotCaptured', snapshot: screenB }).effects).toEqual([
      {
        type: 'RequestPlan',
        goal: GOAL,
        snapshot: screenB,
        replanReason: 'User rejected: Envío',
        memory: {},
        history,
      },
    ]);
  });

  it('the kill switch aborts from any active phase with no further effects', () => {
    const active: AgentState[] = [
      { phase: 'planning', goal: GOAL },
      { phase: 'observing', ...ctx() },
      { phase: 'deciding', snapshot: screenA, ...ctx() },
      { phase: 'acting', snapshot: screenA, decision: tap, ...ctx() },
      { phase: 'awaitingConfirmation', snapshot: screenA, decision: send, ...ctx() },
    ];
    for (const state of active) {
      expect(step(state, { type: 'KillSwitch' })).toEqual({
        state: { phase: 'aborted' },
        effects: [],
      });
    }
  });

  it('terminal states ignore every event', () => {
    const terminal: AgentState[] = [
      { phase: 'done', summary: 'ok' },
      { phase: 'failed', reason: 'x' },
      { phase: 'aborted' },
    ];
    for (const state of terminal) {
      expect(step(state, { type: 'GoalSubmitted', goal: GOAL })).toEqual({ state, effects: [] });
      expect(step(state, { type: 'KillSwitch' })).toEqual({ state, effects: [] });
    }
  });
});

describe('engine step: pause', () => {
  it('holds the next device action while paused and runs it on resume', () => {
    const deciding: AgentState = { phase: 'deciding', snapshot: screenA, ...ctx() };
    const paused = run(
      deciding,
      { type: 'PauseRequested' },
      { type: 'DecisionMade', decision: tap },
    );
    expect(paused.state).toEqual({
      phase: 'paused',
      snapshot: screenA,
      decision: tap,
      ...ctx({ steps: 1, pauseRequested: true }),
    });
    expect(paused.effects).toEqual([]);

    expect(step(paused.state, { type: 'Resumed' })).toEqual({
      state: { phase: 'acting', snapshot: screenA, decision: tap, ...ctx({ steps: 1 }) },
      effects: [{ type: 'Act', action: tap.action }],
    });
  });

  it('resuming before any action just clears the request', () => {
    const observing: AgentState = { phase: 'observing', ...ctx({ pauseRequested: true }) };
    expect(step(observing, { type: 'Resumed' })).toEqual({
      state: { phase: 'observing', ...ctx() },
      effects: [],
    });
  });
});

describe('engine step: recovery and budgets', () => {
  const verifying: AgentState = {
    phase: 'verifying',
    before: screenA,
    after: screenA,
    decision: tap,
    ...ctx({ steps: 1 }),
  };

  it('a failed verification records why and replans on the screen it ended on', () => {
    const { state, effects } = step(verifying, {
      type: 'Verified',
      met: false,
      reason: 'NoEffect',
    });
    const history: StepRecord[] = [
      {
        thought: 'Toco Display',
        action: tap.action,
        target: 'Display',
        result: 'unverified',
        detail: 'NoEffect',
      },
    ];
    expect(state).toEqual({
      phase: 'replanning',
      reason: 'NoEffect',
      snapshot: screenA,
      ...ctx({ steps: 1, replans: 1, history }),
    });
    expect(effects).toEqual([
      {
        type: 'RequestPlan',
        goal: GOAL,
        snapshot: screenA,
        replanReason: 'NoEffect',
        memory: {},
        history,
      },
    ]);
  });

  it('a failed dispatch replans too', () => {
    const acting: AgentState = {
      phase: 'acting',
      snapshot: screenA,
      decision: tap,
      ...ctx({ steps: 1 }),
    };
    const { state, effects } = step(acting, {
      type: 'ActionDispatched',
      ok: false,
      error: 'node gone',
    });
    // The screen moved under the agent: plan again from a fresh capture, not the stale one.
    expect(state).toMatchObject({
      phase: 'replanning',
      reason: 'Action failed: node gone',
      replans: 1,
      history: [{ result: 'failed', detail: 'node gone' }],
    });
    expect('snapshot' in state && state.snapshot).toBe(false);
    expect(effects).toEqual([{ type: 'CaptureSnapshot' }]);
  });

  it('a revised plan restarts from its first sub-goal on the same screen', () => {
    const revised: Plan = {
      subGoals: [{ description: 'Buscar Display', doneWhen: 'Display visible' }],
    };
    const replanning: AgentState = {
      phase: 'replanning',
      reason: 'NoEffect',
      snapshot: screenA,
      ...ctx({ subGoalIndex: 1, steps: 2, replans: 1 }),
    };
    expect(step(replanning, { type: 'PlanReady', plan: revised })).toEqual({
      state: {
        phase: 'deciding',
        snapshot: screenA,
        ...ctx({ plan: revised, subGoalIndex: 0, steps: 2, replans: 1 }),
      },
      effects: [
        {
          type: 'RequestDecision',
          goal: GOAL,
          subGoal: revised.subGoals[0],
          snapshot: screenA,
          memory: {},
          history: [],
        },
      ],
    });
  });

  it('fails when the replan budget for the sub-goal is exhausted', () => {
    const exhausted: AgentState = { ...verifying, replans: 2 } as AgentState;
    const { state } = step(exhausted, { type: 'Verified', met: false, reason: 'NoEffect' });
    expect(state).toEqual({ phase: 'failed', reason: 'Replan budget exceeded: NoEffect' });
  });

  it('fails when the step budget is exhausted', () => {
    const { state } = step(
      { phase: 'deciding', snapshot: screenA, ...ctx({ steps: 5 }) },
      { type: 'DecisionMade', decision: tap },
    );
    expect(state).toEqual({ phase: 'failed', reason: 'Step budget exceeded (5)' });
  });

  it('a port error fails the task', () => {
    const { state } = step(
      { phase: 'observing', ...ctx() },
      { type: 'Error', message: 'LLM timeout' },
    );
    expect(state).toEqual({ phase: 'failed', reason: 'LLM timeout' });
  });

  it('ignores events that do not belong to the current phase', () => {
    const observing: AgentState = { phase: 'observing', ...ctx() };
    expect(step(observing, { type: 'Confirmed' })).toEqual({ state: observing, effects: [] });
    expect(step({ phase: 'idle' }, { type: 'Verified', met: true })).toEqual({
      state: { phase: 'idle' },
      effects: [],
    });
  });

  it('ignores stray events while waiting for confirmation (only the user decides)', () => {
    const waiting: AgentState = {
      phase: 'awaitingConfirmation',
      snapshot: screenA,
      decision: tap,
      ...ctx({ steps: 1 }),
    };
    for (const event of [
      { type: 'ActionDispatched', ok: true },
      { type: 'Verified', met: true },
      { type: 'DecisionMade', decision: tap },
    ] as AgentEvent[]) {
      expect(step(waiting, event)).toEqual({ state: waiting, effects: [] });
    }
  });

  it('ignores a verification result that arrives before the after-snapshot', () => {
    const verifying: AgentState = {
      phase: 'verifying',
      before: screenA,
      decision: tap,
      ...ctx({ steps: 1 }),
    };
    expect(step(verifying, { type: 'Verified', met: true })).toEqual({
      state: verifying,
      effects: [],
    });
  });

  it('ignores events other than the plan while replanning', () => {
    const replanning: AgentState = {
      phase: 'replanning',
      reason: 'NoEffect',
      snapshot: screenA,
      ...ctx({ replans: 1 }),
    };
    expect(step(replanning, { type: 'SnapshotCaptured', snapshot: screenA })).toEqual({
      state: replanning,
      effects: [],
    });
  });
});
