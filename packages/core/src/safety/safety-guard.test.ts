import { describe, expect, it } from 'vitest';

import type { AgentAction, Decision } from '../domain/types';
import { type NodeSpec, snapshot } from '../testing/snapshot-builder';
import { assessDecision, isIrreversible } from './safety-guard';

const decide = (action: AgentAction, irreversible = false): Decision => ({
  thought: 'test',
  action,
  expectation: {},
  irreversible,
});

const tapOn = (index: number) => decide({ kind: 'tap', target: { index } });

const button = (index: number, text: string, extra: Partial<NodeSpec> = {}): NodeSpec => ({
  index,
  role: 'Button',
  text,
  flags: { clickable: true },
  ...extra,
});

describe('assessDecision: irreversible verbs on the target', () => {
  it.each([
    ['Enviar'],
    ['Send'],
    ['Comprar ahora'],
    ['Buy now'],
    ['Pagar'],
    ['Pay $ 55.155'],
    ['Confirmar compra'],
    ['Confirm'],
    ['Eliminar chat'],
    ['Borrar'],
    ['Delete'],
    ['Remove'],
    ['Transferir'],
    ['Publicar'],
    ['Suscribirme'],
    ['Subscribe'],
    ['Llamar'],
    ['Call'],
    ['Finalizar compra'],
    ['Checkout'],
    ['Place order'],
    // Managing apps: seen on the phone when "cerrá la app" drifted into App info.
    ['Forzar detención'],
    ['Force stop'],
    ['Desinstalar'],
    ['Uninstall'],
    ['Borrar almacenamiento'],
    ['Clear storage'],
    ['Clear data'],
    ['Clear cache'],
  ])('flags a tap on "%s"', (label) => {
    const snap = snapshot('com.mercadolibre', [button(1, label)]);
    const result = assessDecision(tapOn(1), snap);
    expect(result.irreversible).toBe(true);
    expect(result.reasons.join()).toMatch(/irreversible action/);
  });

  it('ignores case and accents ("ENVIÁ", "Eliminá")', () => {
    expect(isIrreversible(tapOn(1), snapshot('com.whatsapp', [button(1, 'ENVIÁ')]))).toBe(true);
    expect(isIrreversible(tapOn(1), snapshot('com.whatsapp', [button(1, 'Eliminá')]))).toBe(true);
  });

  it('matches whole words only ("Enviado por Full", "Medios de pago" are safe)', () => {
    const snap = snapshot('com.mercadolibre', [
      button(1, 'Enviado por Full'),
      button(2, 'Medios de pago'),
      button(3, 'Callejón'),
      button(4, 'Sender'),
    ]);
    for (const index of [1, 2, 3, 4]) expect(isIrreversible(tapOn(index), snap)).toBe(false);
  });

  it('reads the content description (WhatsApp send icon has no text)', () => {
    const snap = snapshot('com.whatsapp', [
      { index: 1, role: 'ImageButton', desc: 'Send', flags: { clickable: true } },
    ]);
    expect(isIrreversible(tapOn(1), snap)).toBe(true);
  });

  it('reads the labels of the target descendants (clickable container)', () => {
    const snap = snapshot('com.mercadolibre', [
      { index: 1, role: 'LinearLayout', flags: { clickable: true } },
      { index: 2, parent: 1, role: 'TextView', text: 'Comprar ahora' },
    ]);
    expect(isIrreversible(tapOn(1), snap)).toBe(true);
  });

  it('treats a tap on a node that is not on screen as safe (the verifier will catch it)', () => {
    expect(isIrreversible(tapOn(99), snapshot('com.whatsapp', [button(1, 'Enviar')]))).toBe(false);
  });

  it('only checks the labels of taps and typing targets, not of scroll containers', () => {
    const snap = snapshot('com.whatsapp', [button(1, 'Enviar')]);
    expect(
      isIrreversible(decide({ kind: 'scroll', direction: 'down', target: { index: 1 } }), snap),
    ).toBe(false);
  });
});

describe('assessDecision: context', () => {
  it('keeps the model flag (the guard only escalates, never downgrades)', () => {
    const snap = snapshot('com.android.settings', [button(1, 'Display')]);
    const result = assessDecision(decide({ kind: 'tap', target: { index: 1 } }, true), snap);
    expect(result).toEqual({ irreversible: true, reasons: ['declared irreversible by the model'] });
  });

  it('never asks before talking to the owner, even inside a sensitive app', () => {
    const bank = snapshot('ar.com.santander.rio.mbanking', [button(1, 'Ver saldo')]);
    for (const action of [
      { kind: 'answer', text: 'x' },
      { kind: 'say', text: 'x' },
      { kind: 'askUser', text: '¿x?' },
    ] as const) {
      expect(isIrreversible(decide(action), bank)).toBe(false);
    }
  });

  it('asks for confirmation for any device action inside a sensitive app', () => {
    const bank = snapshot('ar.com.santander.rio.mbanking', [button(1, 'Ver saldo')]);
    expect(assessDecision(tapOn(1), bank)).toEqual({
      irreversible: true,
      reasons: ['sensitive app: ar.com.santander.rio.mbanking'],
    });
    expect(isIrreversible(decide({ kind: 'back' }), bank)).toBe(true);
  });

  it('asks for confirmation before opening a sensitive app', () => {
    const home = snapshot('com.motorola.launcher3', []);
    const open = decide({ kind: 'launchApp', packageName: 'com.mercadopago.wallet' });
    expect(assessDecision(open, home)).toEqual({
      irreversible: true,
      reasons: ['opens a sensitive app: com.mercadopago.wallet'],
    });
    expect(isIrreversible(decide({ kind: 'launchApp', packageName: 'com.whatsapp' }), home)).toBe(
      false,
    );
  });

  it('accepts extra sensitive packages from the policy', () => {
    const snap = snapshot('com.example.broker', [button(1, 'Ver')]);
    expect(isIrreversible(tapOn(1), snap)).toBe(false);
    expect(
      assessDecision(tapOn(1), snap, { sensitivePackages: [/^com\.example\.broker$/] })
        .irreversible,
    ).toBe(true);
  });

  it('treats typing with submit in a messaging app as sending', () => {
    const chat = snapshot('com.whatsapp', [
      { index: 1, role: 'EditText', hint: 'Mensaje', flags: { editable: true } },
    ]);
    const send = decide({
      kind: 'type',
      target: { index: 1 },
      text: 'Dale, el jueves',
      submit: true,
    });
    expect(assessDecision(send, chat)).toEqual({
      irreversible: true,
      reasons: ['submits a message in com.whatsapp'],
    });
    const draft = decide({ kind: 'type', target: { index: 1 }, text: 'Dale, el jueves' });
    expect(isIrreversible(draft, chat)).toBe(false);
  });

  it('typing with submit in a search box is safe', () => {
    const search = snapshot('com.mercadolibre', [
      { index: 1, role: 'EditText', hint: 'Buscar', flags: { editable: true } },
    ]);
    const query = decide({ kind: 'type', target: { index: 1 }, text: 'auriculares', submit: true });
    expect(isIrreversible(query, search)).toBe(false);
  });

  it('never types into a password field without confirmation', () => {
    const login = snapshot('com.example.app', [
      { index: 1, role: 'EditText', flags: { editable: true, password: true } },
    ]);
    const type = decide({ kind: 'type', target: { index: 1 }, text: 'x' });
    expect(assessDecision(type, login)).toEqual({
      irreversible: true,
      reasons: ['types into a password field'],
    });
  });

  it('collects every reason that applies', () => {
    const bank = snapshot('ar.com.santander.rio.mbanking', [button(1, 'Transferir')]);
    const result = assessDecision(decide({ kind: 'tap', target: { index: 1 } }, true), bank);
    expect(result.reasons).toEqual([
      'declared irreversible by the model',
      'sensitive app: ar.com.santander.rio.mbanking',
      'irreversible action: "Transferir"',
    ]);
  });

  it.each([
    [{ kind: 'back' } as const],
    [{ kind: 'home' } as const],
    [{ kind: 'wait', ms: 500 } as const],
    [{ kind: 'remember', key: 'k', value: 'v' } as const],
    [{ kind: 'completeSubGoal', summary: 'ok' } as const],
    [{ kind: 'fail', reason: 'x' } as const],
  ])('never escalates %o in a normal app', (action) => {
    const snap = snapshot('com.whatsapp', [button(1, 'Enviar')]);
    expect(assessDecision(decide(action), snap)).toEqual({ irreversible: false, reasons: [] });
  });
});

describe('assessDecision: state changes (toggles and sliders)', () => {
  // The "Use Dark theme" row on Settings: a clickable container whose switch is not clickable.
  const darkTheme = (checked: boolean) =>
    snapshot('com.android.settings', [
      { index: 1, role: 'LinearLayout', flags: { clickable: true } },
      { index: 2, parent: 1, role: 'TextView', text: 'Use Dark theme' },
      { index: 3, parent: 1, role: 'Switch', flags: { checkable: true, checked } },
      button(4, 'Schedule'),
    ]);

  it('asks before tapping a row that toggles its switch', () => {
    expect(assessDecision(tapOn(1), darkTheme(true))).toEqual({
      irreversible: true,
      reasons: ['toggles "Use Dark theme" (on → off)'],
    });
    expect(assessDecision(tapOn(1), darkTheme(false)).reasons).toEqual([
      'toggles "Use Dark theme" (off → on)',
    ]);
  });

  it('asks before tapping the switch itself', () => {
    const snap = snapshot('com.whatsapp', [
      {
        index: 1,
        role: 'Switch',
        text: 'Notificaciones',
        flags: { clickable: true, checkable: true },
      },
    ]);
    expect(assessDecision(tapOn(1), snap).reasons).toEqual(['toggles "Notificaciones" (off → on)']);
  });

  it('treats radio buttons and checkboxes as toggles too', () => {
    const snap = snapshot('com.android.settings', [
      { index: 1, role: 'RadioButton', text: 'Large', flags: { clickable: true, checkable: true } },
    ]);
    expect(isIrreversible(tapOn(1), snap)).toBe(true);
  });

  it('does not treat a scrollable list as the row of its only switch', () => {
    const snap = snapshot('com.android.settings', [
      { index: 1, role: 'RecyclerView', flags: { scrollable: true, clickable: true } },
      { index: 2, parent: 1, role: 'Switch', flags: { checkable: true } },
    ]);
    expect(isIrreversible(tapOn(1), snap)).toBe(false);
  });

  it('lets the agent open rows that only navigate', () => {
    expect(isIrreversible(tapOn(4), darkTheme(true))).toBe(false);
  });

  it('asks before moving a slider, by tap or by scroll', () => {
    const snap = snapshot('com.android.settings', [
      { index: 1, role: 'SeekBar', desc: 'Brightness level', flags: { scrollable: true } },
      { index: 2, role: 'RecyclerView', flags: { scrollable: true } },
    ]);
    expect(assessDecision(tapOn(1), snap).reasons).toEqual([
      'adjusts the slider "Brightness level"',
    ]);
    const slide = decide({ kind: 'scroll', direction: 'right', target: { index: 1 } });
    expect(isIrreversible(slide, snap)).toBe(true);
    const list = decide({ kind: 'scroll', direction: 'down', target: { index: 2 } });
    expect(isIrreversible(list, snap)).toBe(false);
  });
});
