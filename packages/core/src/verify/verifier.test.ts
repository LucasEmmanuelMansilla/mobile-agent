import { describe, expect, it } from 'vitest';

import { type NodeSpec, snapshot } from '../testing/snapshot-builder';
import { contentChanged, screenFingerprint, verify } from './verifier';

const settings = (nodes: NodeSpec[]) => snapshot('com.android.settings', nodes);

const displayRow: NodeSpec = {
  index: 1,
  role: 'LinearLayout',
  text: 'Display',
  flags: { clickable: true },
};
const darkOff: NodeSpec = {
  index: 2,
  role: 'Switch',
  text: 'Dark theme',
  resourceId: 'android:id/switch_widget',
  flags: { clickable: true, checkable: true, checked: false },
};
const darkOn: NodeSpec = { ...darkOff, flags: { ...darkOff.flags, checked: true } };

const dialog: NodeSpec[] = [
  { index: 10, role: 'TextView', text: 'Allow Baqueano to…?', resourceId: 'android:id/alertTitle' },
  {
    index: 11,
    role: 'Button',
    text: 'Allow',
    resourceId: 'android:id/button1',
    flags: { clickable: true },
  },
];

describe('contentChanged', () => {
  it('is false for identical snapshots', () => {
    expect(contentChanged(settings([displayRow]), settings([displayRow]))).toBe(false);
  });

  it('detects a toggled switch even if nothing else moved', () => {
    expect(contentChanged(settings([darkOff]), settings([darkOn]))).toBe(true);
  });

  it('detects changed text, moved bounds and different packages', () => {
    const base = settings([displayRow]);
    expect(contentChanged(base, settings([{ ...displayRow, text: 'Pantalla' }]))).toBe(true);
    expect(
      contentChanged(
        base,
        settings([{ ...displayRow, bounds: { left: 0, top: 50, right: 100, bottom: 150 } }]),
      ),
    ).toBe(true);
    expect(contentChanged(base, snapshot('com.whatsapp', [displayRow]))).toBe(true);
  });
});

describe('screenFingerprint', () => {
  it('is a short stable hex id', () => {
    const fp = screenFingerprint(settings([displayRow, darkOff]));
    expect(fp).toMatch(/^[0-9a-f]{8}$/);
    expect(screenFingerprint(settings([displayRow, darkOff]))).toBe(fp);
  });

  it('identifies the same screen across content changes (scroll, new texts, toggles)', () => {
    const a = settings([darkOff]);
    const b = settings([
      { ...darkOn, text: 'Tema oscuro', bounds: { left: 0, top: 400, right: 100, bottom: 500 } },
    ]);
    expect(screenFingerprint(a)).toBe(screenFingerprint(b));
  });

  it('counts editable and long-clickable nodes as part of the structure', () => {
    const search: NodeSpec = { index: 5, role: 'EditText', flags: { editable: true } };
    const chat: NodeSpec = { index: 6, role: 'ViewGroup', flags: { longClickable: true } };
    const base = screenFingerprint(settings([displayRow]));
    expect(screenFingerprint(settings([displayRow, search]))).not.toBe(base);
    expect(screenFingerprint(settings([displayRow, chat]))).not.toBe(base);
  });

  it('differs between apps and between structurally different screens', () => {
    const base = screenFingerprint(settings([displayRow, darkOff]));
    expect(screenFingerprint(snapshot('com.whatsapp', [displayRow, darkOff]))).not.toBe(base);
    expect(screenFingerprint(settings([darkOff]))).not.toBe(base);
  });
});

describe('verify', () => {
  it('is met when there is nothing to check', () => {
    expect(verify(settings([displayRow]), settings([displayRow]), {})).toEqual({ met: true });
  });

  it('is met when the screen changed as expected', () => {
    expect(verify(settings([displayRow]), settings([darkOff]), { screenChanges: true })).toEqual({
      met: true,
    });
  });

  it('reports NoEffect when nothing changed but a change was expected', () => {
    expect(verify(settings([displayRow]), settings([displayRow]), { screenChanges: true })).toEqual(
      {
        met: false,
        reason: 'NoEffect',
        detail: 'The screen did not change',
      },
    );
  });

  it('finds expected text in text or content description, ignoring case and placeholders', () => {
    const after = snapshot('com.mercadolibre', [
      { index: 1, role: 'TextView', text: '$[space]55.155[decimals]' },
      { index: 2, role: 'TextView', text: 'Llega', desc: 'Llega gratis el jueves' },
    ]);
    expect(verify(settings([]), after, { textAppears: '$ 55.155' })).toEqual({ met: true });
    expect(verify(settings([]), after, { textAppears: 'llega GRATIS' })).toEqual({ met: true });
  });

  it('reports TextNotFound when the expected text is missing', () => {
    expect(
      verify(settings([displayRow]), settings([darkOff]), { textAppears: 'Night Light' }),
    ).toEqual({
      met: false,
      reason: 'TextNotFound',
      detail: 'Expected text not on screen: "Night Light"',
    });
  });

  it('does not search inside password fields', () => {
    const after = settings([
      { index: 1, role: 'EditText', text: 'hunter2', flags: { password: true } },
    ]);
    expect(verify(settings([]), after, { textAppears: 'hunter2' })).toMatchObject({
      met: false,
      reason: 'TextNotFound',
    });
  });

  it('reports TextStillPresent when text that should disappear is still there', () => {
    const before = settings([displayRow, { index: 3, role: 'TextView', text: 'Borrador' }]);
    expect(verify(before, before, { textDisappears: 'borrador' })).toEqual({
      met: false,
      reason: 'TextStillPresent',
      detail: 'Text still on screen: "borrador"',
    });
    expect(verify(before, settings([displayRow]), { textDisappears: 'borrador' })).toEqual({
      met: true,
    });
  });

  it('counts text as gone once the app it belonged to is gone', () => {
    // "Cerrá la app": home leaves WhatsApp, but the launcher shows a "WhatsApp" icon.
    const chats = snapshot('com.whatsapp', [{ index: 1, role: 'TextView', text: 'WhatsApp' }]);
    const home = snapshot('com.motorola.launcher3', [
      { index: 1, role: 'TextView', text: 'WhatsApp', flags: { clickable: true } },
    ]);
    expect(verify(chats, home, { textDisappears: 'WhatsApp' })).toEqual({ met: true });
  });

  it('reports WrongScreen when the action left the expected app', () => {
    expect(
      verify(settings([displayRow]), snapshot('com.whatsapp', [displayRow]), {
        inApp: 'com.android.settings',
        screenChanges: true,
      }),
    ).toEqual({
      met: false,
      reason: 'WrongScreen',
      detail: 'Expected com.android.settings, got com.whatsapp',
    });
  });

  it('reports UnexpectedDialog when a new dialog popped up, even if the screen changed', () => {
    const result = verify(settings([displayRow]), settings([displayRow, ...dialog]), {
      screenChanges: true,
    });
    expect(result).toEqual({
      met: false,
      reason: 'UnexpectedDialog',
      detail: 'A dialog appeared: "Allow Baqueano to…?"',
    });
  });

  it('detects custom dialogs by role and falls back to any text for the title', () => {
    const custom: NodeSpec[] = [
      { index: 20, role: 'AlertDialog' },
      { index: 21, role: 'TextView', text: 'Actualizá la app' },
      {
        index: 22,
        role: 'Button',
        text: 'Más tarde',
        resourceId: 'android:id/button2',
        flags: { clickable: true },
      },
    ];
    expect(verify(settings([displayRow]), settings([displayRow, ...custom]), {})).toEqual({
      met: false,
      reason: 'UnexpectedDialog',
      detail: 'A dialog appeared: "Más tarde"',
    });
  });

  it('describes a dialog without any text as untitled', () => {
    expect(verify(settings([]), settings([{ index: 30, role: 'BottomSheetDialog' }]), {})).toEqual({
      met: false,
      reason: 'UnexpectedDialog',
      detail: 'A dialog appeared: "untitled"',
    });
  });

  it('does not flag a dialog that was already on screen before the action', () => {
    const before = settings([...dialog]);
    const after = settings([...dialog, { index: 12, role: 'TextView', text: 'Checking…' }]);
    expect(verify(before, after, { screenChanges: true })).toEqual({ met: true });
  });

  it('accepts a dialog the action was meant to open', () => {
    const after = settings([displayRow, ...dialog]);
    expect(verify(settings([displayRow]), after, { textAppears: 'Allow Baqueano' })).toEqual({
      met: true,
    });
  });

  it('checks the app first, then dialogs, then change, then texts', () => {
    const after = snapshot('com.whatsapp', [...dialog]);
    const result = verify(settings([displayRow]), after, {
      inApp: 'com.android.settings',
      textAppears: 'nope',
    });
    expect(result).toMatchObject({ reason: 'WrongScreen' });
  });
});
