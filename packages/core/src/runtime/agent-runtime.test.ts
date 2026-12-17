import type { UiSnapshot } from '@baqueano/protocol';
import { describe, expect, it, vi } from 'vitest';

import { buildContext } from '../context/context-builder';
import type { Decision, DeviceAction, Plan } from '../domain/types';
import type { AgentState } from '../engine/types';
import type { DecisionRequest, PlanRequest } from '../ports/types';
import { snapshot } from '../testing/snapshot-builder';
import { AgentRuntime, type RuntimePorts } from './agent-runtime';

const GOAL = 'Activá el modo oscuro';
const plan: Plan = {
  subGoals: [{ description: 'Activar Dark theme', doneWhen: 'Switch activado' }],
};
const off = snapshot('com.android.settings', [
  { index: 1, role: 'Switch', text: 'Dark theme', flags: { clickable: true, checkable: true } },
]);
const on = snapshot('com.android.settings', [
  {
    index: 1,
    role: 'Switch',
    text: 'Dark theme',
    flags: { clickable: true, checkable: true, checked: true },
  },
]);
const danger = snapshot('com.android.settings', [
  { index: 1, role: 'Button', text: 'Eliminar cuenta', flags: { clickable: true } },
]);

const decision = (action: Decision['action'], over: Partial<Decision> = {}): Decision => ({
  thought: 'paso',
  action,
  expectation: {},
  irreversible: false,
  ...over,
});
const toggle = decision(
  { kind: 'tap', target: { index: 1 } },
  { expectation: { screenChanges: true } },
);
const complete = decision({ kind: 'completeSubGoal', summary: 'Listo' });

/** A device whose screen advances to the next snapshot after each performed action. */
function fakeDevice(screens: UiSnapshot[]) {
  let current = 0;
  const performed: DeviceAction[] = [];
  return {
    performed,
    snapshot: vi.fn(async () => screens[Math.min(current, screens.length - 1)] as UiSnapshot),
    perform: vi.fn(async (action: DeviceAction) => {
      performed.push(action);
      current += 1;
      return { ok: true as const };
    }),
  };
}

function fakeReasoner(plans: Plan[], decisions: Array<Decision | (() => Promise<Decision>)>) {
  const planRequests: PlanRequest[] = [];
  const decisionRequests: DecisionRequest[] = [];
  return {
    planRequests,
    decisionRequests,
    plan: vi.fn(async (request: PlanRequest) => {
      planRequests.push(request);
      const next = plans.shift();
      if (!next) throw new Error('no plan');
      return next;
    }),
    decide: vi.fn(async (request: DecisionRequest) => {
      decisionRequests.push(request);
      const next = decisions.shift();
      if (!next) throw new Error('no decision');
      return typeof next === 'function' ? next() : next;
    }),
  };
}

const fakeClock = () => ({ now: () => 0, sleep: vi.fn(async (_ms: number) => undefined) });

function setup(
  screens: UiSnapshot[],
  plans: Plan[],
  decisions: Array<Decision | (() => Promise<Decision>)>,
  confirm = vi.fn(async (_d: Decision, _reasons: string[]) => true),
) {
  const device = fakeDevice(screens);
  const reasoner = fakeReasoner(plans, decisions);
  const clock = fakeClock();
  const ports: RuntimePorts = {
    perception: device,
    actuation: device,
    reasoner,
    confirmation: { confirm },
    clock,
  };
  return { device, reasoner, clock, confirm, ports };
}

/** A promise plus its resolver, to control when a port call completes. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('AgentRuntime', () => {
  it('runs a task to done, executing each effect against the ports', async () => {
    const { device, reasoner, ports } = setup([off, on], [plan], [toggle, complete]);
    const final = await new AgentRuntime(ports).run(GOAL);

    expect(final).toEqual({ phase: 'done', summary: 'Listo' });
    expect(device.performed).toEqual([{ kind: 'tap', target: { index: 1 } }]);
    // The plan is made looking at the screen the agent starts from.
    expect(reasoner.planRequests).toEqual([
      { goal: GOAL, context: buildContext(off), memory: {}, history: [] },
    ]);
    expect(reasoner.decisionRequests).toHaveLength(2);
  });

  it('gives the reasoner the rendered screen, the current sub-goal and the working memory', async () => {
    const { reasoner, ports } = setup([off, on], [plan], [toggle, complete]);
    await new AgentRuntime(ports).run(GOAL);

    expect(reasoner.decisionRequests[0]).toEqual({
      goal: GOAL,
      subGoal: plan.subGoals[0],
      context: buildContext(off),
      memory: {},
      history: [],
    });
    // After the verified toggle, the next decision sees the new screen and what it just did.
    expect(reasoner.decisionRequests[1]?.context).toContain('checked');
    expect(reasoner.decisionRequests[1]?.history).toEqual([
      { thought: 'paso', action: toggle.action, target: 'Dark theme', result: 'ok' },
    ]);
  });

  it('asks for confirmation with the safety guard reasons and acts only when confirmed', async () => {
    const remove = decision({ kind: 'tap', target: { index: 1 } });
    const { device, confirm, ports } = setup([danger, off], [plan], [remove, complete]);
    await new AgentRuntime(ports).run(GOAL);

    // The screen goes along so the question can name the app.
    expect(confirm).toHaveBeenCalledWith(
      remove,
      ['irreversible action: "Eliminar cuenta"'],
      danger,
    );
    expect(device.performed).toEqual([remove.action]);
  });

  it('when the user rejects, it replans and never performs the action', async () => {
    const remove = decision(
      { kind: 'tap', target: { index: 1 } },
      { thought: 'Elimino la cuenta' },
    );
    const { device, reasoner, ports } = setup(
      [danger],
      [plan, plan],
      [remove, complete],
      vi.fn(async () => false),
    );
    const final = await new AgentRuntime(ports).run(GOAL);

    expect(final.phase).toBe('done');
    expect(device.performed).toEqual([]);
    expect(reasoner.planRequests[1]).toEqual({
      goal: GOAL,
      context: buildContext(danger),
      replanReason: 'User rejected: Elimino la cuenta',
      memory: {},
      history: [
        {
          thought: 'Elimino la cuenta',
          action: remove.action,
          target: 'Eliminar cuenta',
          result: 'rejected',
        },
      ],
    });
  });

  it('asks the owner through the dialog port and hands the answer to the next decision', async () => {
    const ask = decision({ kind: 'askUser', text: '¿A cuál Juan?' });
    const { reasoner, ports } = setup([off], [plan], [ask, complete]);
    const asked: string[] = [];
    const final = await new AgentRuntime({
      ...ports,
      dialog: {
        ask: (question) => {
          asked.push(question);
          return Promise.resolve('al del trabajo');
        },
        cancel: () => undefined,
      },
    }).run(GOAL);

    expect(final.phase).toBe('done');
    expect(asked).toEqual(['¿A cuál Juan?']);
    expect(reasoner.decisionRequests[1]?.history.at(-1)).toMatchObject({
      action: { kind: 'askUser' },
      result: 'ok',
      detail: 'al del trabajo',
    });
  });

  it('hands what Android answered to a system action over to the next decision', async () => {
    const status = decision({ kind: 'deviceStatus' });
    const { reasoner, ports } = setup([off], [plan], [status, complete]);
    ports.actuation.perform = vi.fn(async () => ({ ok: true as const, detail: 'battery 80%' }));
    await new AgentRuntime(ports).run(GOAL);
    expect(reasoner.decisionRequests[1]?.history.at(-1)).toMatchObject({
      action: { kind: 'deviceStatus' },
      result: 'ok',
      detail: 'battery 80%',
    });
  });

  it('without a dialog port (or with a broken one) a question gets no answer', async () => {
    const ask = decision({ kind: 'askUser', text: '¿A cuál Juan?' });
    const { reasoner, ports } = setup([off], [plan], [ask, complete]);
    await new AgentRuntime(ports).run(GOAL);
    expect(reasoner.decisionRequests[1]?.history.at(-1)).toMatchObject({
      result: 'unverified',
      detail: 'no answer',
    });

    const again = setup([off], [plan], [ask, complete]);
    await new AgentRuntime({
      ...again.ports,
      dialog: { ask: () => Promise.reject(new Error('no mic')), cancel: () => undefined },
    }).run(GOAL);
    expect(again.reasoner.decisionRequests[1]?.history.at(-1)).toMatchObject({
      detail: 'no answer',
    });
  });

  it('turns a failing port into a failed run with its message', async () => {
    const { ports } = setup([off], [], []);
    ports.reasoner.plan = vi.fn(async () => {
      throw new Error('LLM timeout');
    });
    expect(await new AgentRuntime(ports).run(GOAL)).toEqual({
      phase: 'failed',
      reason: 'LLM timeout',
    });
  });

  it('turns a rejected device action into a replan reason', async () => {
    const { reasoner, ports } = setup([off, on], [plan, plan], [toggle, complete]);
    ports.actuation.perform = vi.fn(async () => ({ ok: false as const, error: 'node gone' }));
    await new AgentRuntime(ports).run(GOAL);
    expect(reasoner.planRequests[1]?.replanReason).toBe('Action failed: node gone');
  });

  it('reports verification failures as a replan reason (e.g. NoEffect)', async () => {
    // The tap "works" but the screen never changes: verifier says NoEffect, agent replans.
    const { reasoner, ports } = setup([off, off], [plan, plan], [toggle, complete]);
    await new AgentRuntime(ports).run(GOAL);
    expect(reasoner.planRequests[1]?.replanReason).toBe('NoEffect: The screen did not change');
  });

  it('kill switch during an in-flight call aborts at once and ignores the late result', async () => {
    const pending = deferred<Decision>();
    const { device, ports } = setup([off, on], [plan], [() => pending.promise]);
    const runtime = new AgentRuntime(ports);
    const run = runtime.run(GOAL);

    await vi.waitFor(() => expect(runtime.state.phase).toBe('deciding'));
    runtime.kill();
    expect(runtime.state).toEqual({ phase: 'aborted' });

    pending.resolve(toggle);
    expect(await run).toEqual({ phase: 'aborted' });
    expect(device.performed).toEqual([]);
  });

  it('pause holds the next device action until resume', async () => {
    const pending = deferred<Decision>();
    const { device, ports } = setup([off, on], [plan], [() => pending.promise, complete]);
    const runtime = new AgentRuntime(ports);
    const run = runtime.run(GOAL);

    await vi.waitFor(() => expect(runtime.state.phase).toBe('deciding'));
    runtime.pause();
    pending.resolve(toggle);
    await vi.waitFor(() => expect(runtime.state.phase).toBe('paused'));
    expect(device.performed).toEqual([]);

    runtime.resume();
    expect((await run).phase).toBe('done');
    expect(device.performed).toEqual([toggle.action]);
  });

  it('waits on the clock for wait actions instead of touching the device', async () => {
    const wait = decision({ kind: 'wait', ms: 500 });
    const { device, clock, ports } = setup([off], [plan], [wait, complete]);
    await new AgentRuntime(ports).run(GOAL);

    expect(clock.sleep).toHaveBeenCalledWith(500);
    expect(device.perform).not.toHaveBeenCalled();
  });

  it('lets the UI settle on the clock before every capture', async () => {
    const { clock, ports } = setup([off, on], [plan], [toggle, complete]);
    await new AgentRuntime(ports, { settleMs: 300 }).run(GOAL);
    expect(clock.sleep).toHaveBeenCalledWith(300);
    expect(clock.sleep.mock.calls.every(([ms]) => ms === 300)).toBe(true);
  });

  it('reports every transition so the overlay and the trace can follow the run', async () => {
    const phases: AgentState['phase'][] = [];
    const { ports } = setup([off, on], [plan], [toggle, complete]);
    await new AgentRuntime(ports, { onTransition: (state) => phases.push(state.phase) }).run(GOAL);
    expect(phases).toEqual([
      'planning',
      // The screen captured for planning is reused for the first decision.
      'planning',
      'deciding',
      // Flipping a switch always asks the owner first (safety guard).
      'awaitingConfirmation',
      'acting',
      'verifying',
      'verifying',
      'deciding',
      'done',
    ]);
  });

  it('can only run once', async () => {
    const { ports } = setup([off, on], [plan], [toggle, complete]);
    const runtime = new AgentRuntime(ports);
    await runtime.run(GOAL);
    await expect(runtime.run(GOAL)).rejects.toThrow('AgentRuntime: already started');
  });
});
