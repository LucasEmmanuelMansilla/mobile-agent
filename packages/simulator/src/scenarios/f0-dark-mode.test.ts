/**
 * F0 acceptance scenarios: "Activá el modo oscuro" end to end on a simulated phone.
 * Screens mirror the real Settings screens dumped in spike 01 (system UI in English).
 */
import {
  AgentRuntime,
  type Decision,
  type DecisionRequest,
  type Expectation,
  type Plan,
} from '@baqueano/core';
import { snapshot } from '@baqueano/core/testing';
import { describe, expect, it } from 'vitest';

import { ManualClock } from '../manual-clock';
import {
  ScriptedConfirmation,
  ScriptedReasoner,
  type ScriptedDecision,
} from '../scripted-reasoner';
import { SimulatedDevice } from '../simulated-device';

const GOAL = 'Activá el modo oscuro';
const SETTINGS = 'com.android.settings';

const launcher = snapshot('com.motorola.launcher3', [
  { index: 1, role: 'TextView', text: 'WhatsApp', flags: { clickable: true } },
]);
const settingsMain = snapshot(SETTINGS, [
  { index: 1, role: 'RecyclerView', flags: { scrollable: true } },
  { index: 2, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
  { index: 3, parent: 2, role: 'TextView', text: 'Network & internet' },
  { index: 4, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
  { index: 5, parent: 4, role: 'TextView', text: 'Display' },
  { index: 6, parent: 4, role: 'TextView', text: 'Dark theme, font size, brightness' },
  { index: 7, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
  { index: 8, parent: 7, role: 'TextView', text: 'Battery' },
]);
const display = (dark: boolean) =>
  snapshot(SETTINGS, [
    { index: 1, role: 'RecyclerView', flags: { scrollable: true } },
    { index: 2, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
    { index: 3, parent: 2, role: 'TextView', text: 'Brightness level' },
    { index: 4, parent: 1, role: 'TextView', text: 'Appearance' },
    { index: 5, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
    { index: 6, parent: 5, role: 'TextView', text: 'Dark theme' },
    {
      index: 7,
      parent: 5,
      role: 'Switch',
      resourceId: 'android:id/switch_widget',
      flags: { clickable: true, checkable: true, checked: dark },
    },
  ]);
const batterySaverPopup = snapshot(SETTINGS, [
  { index: 1, role: 'TextView', text: 'Battery Saver is on', resourceId: 'android:id/alertTitle' },
  {
    index: 2,
    role: 'Button',
    text: 'OK',
    resourceId: 'android:id/button1',
    flags: { clickable: true },
  },
]);

function newPhone() {
  return new SimulatedDevice({
    start: 'launcher',
    screens: {
      launcher,
      settingsMain,
      display: display(false),
      displayDark: display(true),
      batterySaverPopup,
    },
    transitions: [
      { from: 'launcher', on: { kind: 'launchApp', packageName: SETTINGS }, to: 'settingsMain' },
      { from: 'settingsMain', on: { kind: 'tap', label: 'Display' }, to: 'display' },
      { from: 'display', on: { kind: 'tap', label: 'Dark theme' }, to: 'displayDark' },
      { from: 'batterySaverPopup', on: { kind: 'tap', label: 'OK' }, to: 'displayDark' },
    ],
  });
}

const PLAN: Plan = {
  subGoals: [
    { description: 'Abrir Ajustes > Display', doneWhen: 'Se ve "Brightness level"' },
    { description: 'Activar Dark theme', doneWhen: 'El switch Dark theme está activado' },
  ],
};

const base = (over: Partial<Decision> & Pick<Decision, 'action'>): Decision => ({
  thought: '',
  expectation: {},
  irreversible: false,
  ...over,
});

/** Scripted brain step that reads the rendered context to find the node by its label. */
const tapLabel =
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

const openSettings = base({
  thought: 'Abro Ajustes',
  action: { kind: 'launchApp', packageName: SETTINGS },
  expectation: { inApp: SETTINGS, screenChanges: true },
});
const complete = (summary: string) => base({ action: { kind: 'completeSubGoal', summary } });

/** The owner approves by default: turning Dark theme on is the goal, so they would say yes. */
function run(
  phone: SimulatedDevice,
  reasoner: ScriptedReasoner,
  confirmation = new ScriptedConfirmation({ otherwise: true }),
) {
  const runtime = new AgentRuntime({
    perception: phone,
    actuation: phone,
    reasoner,
    confirmation,
    clock: new ManualClock(),
  });
  return runtime.run(GOAL);
}

describe('F0 · Activá el modo oscuro', () => {
  it('happy path: opens Settings, enters Display and turns Dark theme on in 5 decisions', async () => {
    const phone = newPhone();
    const reasoner = new ScriptedReasoner({
      plans: [PLAN],
      decisions: [
        openSettings,
        tapLabel('Display', { screenChanges: true, textAppears: 'Brightness level' }),
        complete('Estoy en Display'),
        tapLabel('Dark theme', { screenChanges: true }),
        complete('Modo oscuro activado'),
      ],
    });

    const confirmation = new ScriptedConfirmation({ otherwise: true });
    const final = await run(phone, reasoner, confirmation);

    expect(final).toEqual({ phase: 'done', summary: 'Modo oscuro activado' });
    // Flipping a system setting always goes through the owner, whatever the model declared.
    expect(confirmation.asked.map((q) => q.reasons)).toEqual([['toggles "Dark theme" (off → on)']]);
    expect(phone.currentScreen).toBe('displayDark');
    expect(phone.actions.map((a) => a.kind)).toEqual(['launchApp', 'tap', 'tap']);
    expect(reasoner.decisionRequests).toHaveLength(5);
    expect(reasoner.decisionRequests[1]?.context).toContain(
      '"Display · Dark theme, font size, brightness" (clickable)',
    );
  });

  it('leaves Dark theme alone when the owner rejects the change', async () => {
    const phone = newPhone();
    const reasoner = new ScriptedReasoner({
      plans: [PLAN],
      decisions: [
        openSettings,
        tapLabel('Display', { screenChanges: true, textAppears: 'Brightness level' }),
        complete('Estoy en Display'),
        tapLabel('Dark theme', { screenChanges: true }),
      ],
    });

    const final = await run(phone, reasoner, new ScriptedConfirmation({ otherwise: false }));

    expect(final.phase).not.toBe('done');
    expect(phone.currentScreen).toBe('display');
    expect(phone.actions.map((a) => a.kind)).toEqual(['launchApp', 'tap']);
  });

  it('recovers from a tap that does nothing (NoEffect → replan → retry)', async () => {
    const phone = newPhone();
    const reasoner = new ScriptedReasoner({
      plans: [PLAN, PLAN],
      decisions: [
        openSettings,
        tapLabel('Display', { screenChanges: true }, () => phone.injectFault({ type: 'noEffect' })),
        // After the replan we are still on the Settings main screen.
        tapLabel('Display', { screenChanges: true, textAppears: 'Brightness level' }),
        complete('Estoy en Display'),
        tapLabel('Dark theme', { screenChanges: true }),
        complete('Modo oscuro activado'),
      ],
    });

    const final = await run(phone, reasoner);

    expect(final.phase).toBe('done');
    expect(phone.currentScreen).toBe('displayDark');
    expect(reasoner.planRequests[1]?.replanReason).toBe('NoEffect: The screen did not change');
  });

  it('recovers from an unexpected popup (UnexpectedDialog → replan → dismiss → confirm)', async () => {
    const phone = newPhone();
    const afterPopup: Plan = {
      subGoals: [
        { description: 'Cerrar el aviso de Battery Saver', doneWhen: 'No hay aviso' },
        { description: 'Confirmar que Dark theme quedó activado', doneWhen: 'Switch activado' },
      ],
    };
    const reasoner = new ScriptedReasoner({
      plans: [PLAN, afterPopup],
      decisions: [
        openSettings,
        tapLabel('Display', { screenChanges: true, textAppears: 'Brightness level' }),
        complete('Estoy en Display'),
        tapLabel('Dark theme', { screenChanges: true }, () =>
          phone.injectFault({ type: 'dialog', screen: 'batterySaverPopup' }),
        ),
        tapLabel('OK', { textDisappears: 'Battery Saver is on' }),
        complete('Aviso cerrado'),
        (request) => {
          expect(request.context).toContain('checked');
          return complete('Modo oscuro activado');
        },
      ],
    });

    const final = await run(phone, reasoner);

    expect(final).toEqual({ phase: 'done', summary: 'Modo oscuro activado' });
    expect(phone.currentScreen).toBe('displayDark');
    expect(reasoner.planRequests[1]?.replanReason).toBe(
      'UnexpectedDialog: A dialog appeared: "Battery Saver is on"',
    );
  });

  it('gives up with a clear reason when the replan budget runs out', async () => {
    const phone = newPhone();
    const stubborn = () =>
      tapLabel('Display', { screenChanges: true }, () => phone.injectFault({ type: 'noEffect' }));
    const reasoner = new ScriptedReasoner({
      plans: [PLAN, PLAN, PLAN, PLAN],
      decisions: [openSettings, stubborn(), stubborn(), stubborn(), stubborn()],
    });

    const final = await run(phone, reasoner);

    expect(final).toEqual({
      phase: 'failed',
      reason: 'Replan budget exceeded: NoEffect: The screen did not change',
    });
    expect(phone.currentScreen).toBe('settingsMain');
  });
});
