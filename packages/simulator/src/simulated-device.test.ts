import { snapshot } from '@baqueano/core/testing';
import { describe, expect, it } from 'vitest';

import { SimulatedDevice } from './simulated-device';

const home = snapshot('com.motorola.launcher3', [
  { index: 1, role: 'TextView', text: 'Settings', flags: { clickable: true } },
]);
const settings = snapshot('com.android.settings', [
  { index: 1, role: 'LinearLayout', flags: { clickable: true } },
  { index: 2, parent: 1, role: 'TextView', text: 'Display' },
  { index: 3, role: 'LinearLayout', text: 'Battery', flags: { clickable: true } },
]);
const display = snapshot('com.android.settings', [
  { index: 1, role: 'Switch', text: 'Dark theme', flags: { clickable: true, checkable: true } },
]);
const displayDark = snapshot('com.android.settings', [
  {
    index: 1,
    role: 'Switch',
    text: 'Dark theme',
    flags: { clickable: true, checkable: true, checked: true },
  },
]);
const popup = snapshot('com.android.settings', [
  {
    index: 1,
    role: 'Button',
    text: 'OK',
    resourceId: 'android:id/button1',
    flags: { clickable: true },
  },
]);

const newDevice = () =>
  new SimulatedDevice({
    start: 'home',
    screens: { home, settings, display, displayDark, popup },
    transitions: [
      {
        from: 'home',
        on: { kind: 'launchApp', packageName: 'com.android.settings' },
        to: 'settings',
      },
      { from: 'settings', on: { kind: 'tap', label: 'display' }, to: 'display' },
      { from: 'display', on: { kind: 'tap', label: 'Dark theme' }, to: 'displayDark' },
      { from: '*', on: { kind: 'home' }, to: 'home' },
    ],
  });

describe('SimulatedDevice', () => {
  it('starts on the start screen', async () => {
    const device = newDevice();
    expect(device.currentScreen).toBe('home');
    expect(await device.snapshot()).toEqual(home);
  });

  it('follows transitions: launch app, tap by label (case-insensitive, via descendants)', async () => {
    const device = newDevice();
    expect(
      await device.perform({ kind: 'launchApp', packageName: 'com.android.settings' }),
    ).toEqual({ ok: true });
    expect(device.currentScreen).toBe('settings');
    expect(await device.perform({ kind: 'tap', target: { index: 1 } })).toEqual({ ok: true });
    expect(device.currentScreen).toBe('display');
    await device.perform({ kind: 'tap', target: { index: 1 } });
    expect(await device.snapshot()).toEqual(displayDark);
  });

  it('a tap on a label-less switch counts as a tap on its row (as on Android)', async () => {
    const row = snapshot('com.android.settings', [
      { index: 1, role: 'LinearLayout', flags: { clickable: true } },
      { index: 2, parent: 1, role: 'TextView', text: 'Dark theme' },
      { index: 3, parent: 1, role: 'Switch', flags: { clickable: true, checkable: true } },
    ]);
    const device = new SimulatedDevice({
      start: 'row',
      screens: { row, on: displayDark },
      transitions: [{ from: 'row', on: { kind: 'tap', label: 'Dark theme' }, to: 'on' }],
    });
    await device.perform({ kind: 'tap', target: { index: 3 } });
    expect(device.currentScreen).toBe('on');
  });

  it('a tap on an element without a transition succeeds but changes nothing (inert element)', async () => {
    const device = newDevice();
    await device.perform({ kind: 'launchApp', packageName: 'com.android.settings' });
    expect(await device.perform({ kind: 'tap', target: { index: 3 } })).toEqual({ ok: true });
    expect(device.currentScreen).toBe('settings');
  });

  it('fails a tap or type on a node that is not on screen', async () => {
    const device = newDevice();
    expect(await device.perform({ kind: 'tap', target: { index: 42 } })).toEqual({
      ok: false,
      error: 'Node [42] is not on screen',
    });
    expect(await device.perform({ kind: 'type', target: { index: 42 }, text: 'x' })).toMatchObject({
      ok: false,
    });
  });

  it('goes back through history, and back on the first screen stays put', async () => {
    const device = newDevice();
    await device.perform({ kind: 'launchApp', packageName: 'com.android.settings' });
    await device.perform({ kind: 'tap', target: { index: 1 } });
    await device.perform({ kind: 'back' });
    expect(device.currentScreen).toBe('settings');
    await device.perform({ kind: 'back' });
    await device.perform({ kind: 'back' });
    expect(device.currentScreen).toBe('home');
  });

  it('supports wildcard transitions (home from anywhere)', async () => {
    const device = newDevice();
    await device.perform({ kind: 'launchApp', packageName: 'com.android.settings' });
    await device.perform({ kind: 'home' });
    expect(device.currentScreen).toBe('home');
  });

  it('wait and scroll without transitions keep the screen', async () => {
    const device = newDevice();
    expect(await device.perform({ kind: 'wait', ms: 100 })).toEqual({ ok: true });
    expect(await device.perform({ kind: 'scroll', direction: 'down' })).toEqual({ ok: true });
    expect(device.currentScreen).toBe('home');
  });

  it('matches typing on a field by its label, and scrolling by direction', async () => {
    const search = snapshot('com.mercadolibre', [
      { index: 1, role: 'EditText', text: 'Buscar en Mercado Libre', flags: { editable: true } },
    ]);
    const results = snapshot('com.mercadolibre', [
      { index: 1, role: 'TextView', text: 'Auriculares' },
    ]);
    const more = snapshot('com.mercadolibre', [
      { index: 1, role: 'TextView', text: 'Más auriculares' },
    ]);
    const ml = new SimulatedDevice({
      start: 'search',
      screens: { search, results, more },
      transitions: [
        { from: 'search', on: { kind: 'type', label: 'buscar' }, to: 'results' },
        { from: 'results', on: { kind: 'scroll', direction: 'down' }, to: 'more' },
        { from: 'more', on: { kind: 'type' }, to: 'search' },
      ],
    });
    await ml.perform({ kind: 'type', target: { index: 1 }, text: 'auriculares', submit: true });
    expect(ml.currentScreen).toBe('results');
    await ml.perform({ kind: 'scroll', direction: 'up' });
    expect(ml.currentScreen).toBe('results');
    await ml.perform({ kind: 'scroll', direction: 'down' });
    expect(ml.currentScreen).toBe('more');
    await ml.perform({ kind: 'launchApp', packageName: 'com.whatsapp' });
    expect(ml.currentScreen).toBe('more');
    await ml.perform({ kind: 'type', target: { index: 1 }, text: 'x' });
    expect(ml.currentScreen).toBe('search');
  });

  it('logs every action it received, in order', async () => {
    const device = newDevice();
    await device.perform({ kind: 'launchApp', packageName: 'com.android.settings' });
    await device.perform({ kind: 'tap', target: { index: 99 } });
    expect(device.actions).toEqual([
      { kind: 'launchApp', packageName: 'com.android.settings' },
      { kind: 'tap', target: { index: 99 } },
    ]);
  });

  describe('fault injection (one-shot, consumed by the next action)', () => {
    it('noEffect: the action is accepted but nothing happens', async () => {
      const device = newDevice();
      await device.perform({ kind: 'launchApp', packageName: 'com.android.settings' });
      device.injectFault({ type: 'noEffect' });
      expect(await device.perform({ kind: 'tap', target: { index: 1 } })).toEqual({ ok: true });
      expect(device.currentScreen).toBe('settings');
      await device.perform({ kind: 'tap', target: { index: 1 } });
      expect(device.currentScreen).toBe('display');
    });

    it('error: the action fails with the given message', async () => {
      const device = newDevice();
      device.injectFault({ type: 'error', message: 'service disconnected' });
      expect(await device.perform({ kind: 'home' })).toEqual({
        ok: false,
        error: 'service disconnected',
      });
    });

    it('dialog: an unexpected popup covers the screen after the action', async () => {
      const device = newDevice();
      await device.perform({ kind: 'launchApp', packageName: 'com.android.settings' });
      device.injectFault({ type: 'dialog', screen: 'popup' });
      await device.perform({ kind: 'tap', target: { index: 1 } });
      expect(device.currentScreen).toBe('popup');
      await device.perform({ kind: 'back' });
      expect(device.currentScreen).toBe('display');
    });
  });

  it('rejects a graph that references unknown screens', () => {
    expect(
      () => new SimulatedDevice({ start: 'nope', screens: { home }, transitions: [] }),
    ).toThrow(/unknown start screen "nope"/);
    expect(
      () =>
        new SimulatedDevice({
          start: 'home',
          screens: { home },
          transitions: [{ from: 'home', on: { kind: 'home' }, to: 'ghost' }],
        }),
    ).toThrow(/unknown screen "ghost"/);
    const device = newDevice();
    expect(() => device.injectFault({ type: 'dialog', screen: 'ghost' })).toThrow(
      /unknown screen "ghost"/,
    );
  });
});

describe('SimulatedDevice: typed text', () => {
  const chat = snapshot('com.whatsapp', [
    { index: 1, role: 'EditText', hint: 'Message', flags: { editable: true } },
  ]);
  const typed = snapshot('com.whatsapp', [
    { index: 1, role: 'EditText', text: '{typed}', flags: { editable: true } },
    { index: 2, role: 'ImageButton', desc: 'Send', flags: { clickable: true } },
  ]);
  const sent = snapshot('com.whatsapp', [
    { index: 1, role: 'TextView', text: '{typed}' },
    { index: 2, role: 'EditText', hint: 'Message', flags: { editable: true } },
  ]);
  const newChat = () =>
    new SimulatedDevice({
      start: 'chat',
      screens: { chat, typed, sent },
      transitions: [
        { from: 'chat', on: { kind: 'type', label: 'message' }, to: 'typed' },
        { from: 'typed', on: { kind: 'tap', label: 'send' }, to: 'sent' },
      ],
    });

  it('shows what was typed wherever a screen says {typed}, and keeps a record of it', async () => {
    const phone = newChat();
    await phone.perform({
      kind: 'type',
      target: { index: 1 },
      text: 'Llego tarde.',
      submit: false,
    });
    expect((await phone.snapshot()).nodes[0]?.text).toBe('Llego tarde.');
    await phone.perform({ kind: 'tap', target: { index: 2 } });
    expect((await phone.snapshot()).nodes[0]?.text).toBe('Llego tarde.');
    expect(phone.typed).toEqual(['Llego tarde.']);
  });

  it('shows an empty text before anything was typed', async () => {
    const phone = new SimulatedDevice({ start: 'sent', screens: { sent }, transitions: [] });
    expect((await phone.snapshot()).nodes[0]?.text).toBe('');
  });
});
