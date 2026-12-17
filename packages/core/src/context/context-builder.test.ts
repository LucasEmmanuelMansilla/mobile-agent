import { describe, expect, it } from 'vitest';

import { snapshot } from '../testing/snapshot-builder';
import { buildContext } from './context-builder';

const clickable = { clickable: true };

describe('buildContext', () => {
  it('renders the app header and one line per interactive node with its flags', () => {
    const snap = snapshot('com.android.settings', [
      { index: 1, role: 'RecyclerView', flags: { scrollable: true } },
      {
        index: 2,
        parent: 1,
        role: 'Switch',
        text: 'Dark theme',
        flags: { clickable: true, checkable: true, checked: true },
      },
      {
        index: 3,
        parent: 1,
        role: 'Switch',
        text: 'Night Light',
        flags: { clickable: true, checkable: true },
      },
    ]);

    expect(buildContext(snap)).toBe(
      [
        'app: com.android.settings',
        '[1] RecyclerView "Dark theme · Night Light" (scrollable)',
        '[2] Switch "Dark theme" (clickable, checkable, checked)',
        '[3] Switch "Night Light" (clickable, checkable, unchecked)',
      ].join('\n'),
    );
  });

  describe('labels (spike 01 rules)', () => {
    it('prefers the content description when it contains the visible text', () => {
      // Mercado Libre: text="Llega", desc="Llega gratis el jueves"
      const snap = snapshot('com.mercadolibre', [
        {
          index: 1,
          role: 'TextView',
          text: 'Llega',
          desc: 'Llega gratis el jueves',
          flags: clickable,
        },
      ]);
      expect(buildContext(snap)).toContain('[1] TextView "Llega gratis el jueves" (clickable)');
    });

    it('deduplicates text and description when they are equal', () => {
      const snap = snapshot('com.mercadolibre', [
        { index: 1, role: 'LinearLayout', text: 'Marca', desc: 'marca', flags: clickable },
      ]);
      expect(buildContext(snap)).toContain('[1] LinearLayout "Marca" (clickable)');
    });

    it('joins text and description when they carry different information', () => {
      const snap = snapshot('com.mercadolibre', [
        { index: 1, role: 'Button', text: 'Anker', desc: 'Tienda oficial', flags: clickable },
      ]);
      expect(buildContext(snap)).toContain('[1] Button "Anker · Tienda oficial" (clickable)');
    });

    it('strips template placeholders and invisible characters from prices', () => {
      const snap = snapshot('com.mercadolibre', [
        { index: 1, role: 'TextView', text: '$[space]55.155[decimals]', flags: clickable },
        { index: 2, role: 'TextView', text: '\uFEFF 4.8 | +1000\u200B vendidos', flags: clickable },
      ]);
      const ctx = buildContext(snap);
      expect(ctx).toContain('[1] TextView "$ 55.155" (clickable)');
      expect(ctx).toContain('[2] TextView "4.8 | +1000 vendidos" (clickable)');
    });

    it('builds the label of a clickable container from its descendants, in order', () => {
      const snap = snapshot('com.mercadolibre', [
        {
          index: 1,
          role: 'View',
          resourceId: 'com.mercadolibre:id/polycard_component',
          flags: clickable,
        },
        { index: 2, parent: 1, role: 'TextView', text: 'Auriculares Bluetooth' },
        { index: 3, parent: 1, role: 'View' },
        { index: 4, parent: 3, role: 'TextView', text: '$[space]55.155[decimals]' },
        { index: 5, parent: 3, role: 'TextView', text: 'Llega', desc: 'Llega gratis el jueves' },
      ]);
      expect(buildContext(snap)).toContain(
        '[1] View "Auriculares Bluetooth · $ 55.155 · Llega gratis el jueves" (clickable)',
      );
    });

    it('does not repeat the same piece twice in a container label', () => {
      const snap = snapshot('com.mercadolibre', [
        { index: 1, role: 'LinearLayout', flags: clickable },
        { index: 2, parent: 1, role: 'TextView', text: 'Marca' },
        { index: 3, parent: 1, role: 'ImageView', desc: 'Marca' },
      ]);
      expect(buildContext(snap)).toContain('[1] LinearLayout "Marca" (clickable)');
    });

    it('keeps a whole message by default, so the agent can read it out loud', () => {
      const message = 'Hola, ¿cómo andás? '.repeat(13).trim(); // ~250 characters
      const snap = snapshot('com.whatsapp', [
        { index: 1, role: 'ViewGroup', flags: { longClickable: true } },
        { index: 2, parent: 1, role: 'TextView', text: message },
      ]);
      expect(buildContext(snap)).toContain(`"${message}"`);
    });

    it('truncates long labels', () => {
      const snap = snapshot('com.whatsapp', [
        { index: 1, role: 'TextView', text: 'a'.repeat(200), flags: clickable },
      ]);
      expect(buildContext(snap, { maxLabelLength: 10 })).toContain(
        '[1] TextView "aaaaaaaaa…" (clickable)',
      );
    });
  });

  describe('non-interactive text', () => {
    it('lists standalone text that no interactive node already covers', () => {
      const snap = snapshot('com.android.settings', [
        { index: 1, role: 'TextView', text: 'Appearance' },
        { index: 2, role: 'LinearLayout', flags: clickable },
        { index: 3, parent: 2, role: 'TextView', text: 'Font size' },
      ]);
      expect(buildContext(snap)).toBe(
        [
          'app: com.android.settings',
          '  · "Appearance"',
          '[2] LinearLayout "Font size" (clickable)',
        ].join('\n'),
      );
    });
  });

  describe('noise and safety', () => {
    it('omits interactive nodes with no label at all (e.g. partially visible cards)', () => {
      const snap = snapshot('com.mercadolibre', [
        { index: 1, role: 'View', flags: clickable },
        { index: 2, role: 'Button', text: 'Carrito', flags: clickable },
      ]);
      const ctx = buildContext(snap);
      expect(ctx).not.toContain('[1]');
      expect(ctx).toContain('[2] Button "Carrito" (clickable)');
    });

    it('keeps a label-less switch with its state, borrowing the label of its row', () => {
      // Android Settings: the row has the title, the Switch itself has no text.
      const snap = snapshot('com.android.settings', [
        { index: 1, role: 'LinearLayout', flags: { clickable: true } },
        { index: 2, parent: 1, role: 'TextView', text: 'Dark theme' },
        {
          index: 3,
          parent: 1,
          role: 'Switch',
          flags: { clickable: true, checkable: true, checked: true },
        },
      ]);
      expect(buildContext(snap)).toBe(
        [
          'app: com.android.settings',
          '[1] LinearLayout "Dark theme" (clickable)',
          '[3] Switch "Dark theme" (clickable, checkable, checked)',
        ].join('\n'),
      );
    });

    it('keeps empty editable fields and shows their placeholder', () => {
      const snap = snapshot('com.mercadolibre', [
        {
          index: 1,
          role: 'EditText',
          hint: 'Buscar en Mercado Libre',
          flags: { editable: true, focused: true },
        },
      ]);
      expect(buildContext(snap)).toContain(
        '[1] EditText "" placeholder "Buscar en Mercado Libre" (editable, focused)',
      );
    });

    it('never reveals the content of password fields', () => {
      const snap = snapshot('com.example.bank', [
        { index: 1, role: 'EditText', text: 'hunter2', flags: { editable: true, password: true } },
      ]);
      const ctx = buildContext(snap);
      expect(ctx).not.toContain('hunter2');
      expect(ctx).toContain('[1] EditText "•••" (editable, password)');
    });

    it('does not leak a password field through a container label', () => {
      const snap = snapshot('com.example.bank', [
        { index: 1, role: 'LinearLayout', flags: clickable },
        { index: 2, parent: 1, role: 'TextView', text: 'Clave' },
        { index: 3, parent: 1, role: 'EditText', text: 'hunter2', flags: { password: true } },
      ]);
      expect(buildContext(snap)).not.toContain('hunter2');
    });

    it('keeps an empty password field without inventing a mask', () => {
      const snap = snapshot('com.example.bank', [
        { index: 1, role: 'EditText', hint: 'Clave', flags: { editable: true, password: true } },
      ]);
      expect(buildContext(snap)).toContain(
        '[1] EditText "" placeholder "Clave" (editable, password)',
      );
    });

    it('marks long-clickable nodes (e.g. chats that open a context menu)', () => {
      const snap = snapshot('com.whatsapp', [
        {
          index: 1,
          role: 'ViewGroup',
          text: 'Juan',
          flags: { clickable: true, longClickable: true },
        },
      ]);
      expect(buildContext(snap)).toContain('[1] ViewGroup "Juan" (clickable, long-clickable)');
    });

    it('marks disabled nodes', () => {
      const snap = snapshot('com.whatsapp', [
        { index: 1, role: 'Button', text: 'Enviar', flags: { clickable: true, enabled: false } },
      ]);
      expect(buildContext(snap)).toContain('[1] Button "Enviar" (clickable, disabled)');
    });

    it('escapes double quotes inside labels', () => {
      const snap = snapshot('com.whatsapp', [
        { index: 1, role: 'TextView', text: 'Dijo "hola"', flags: clickable },
      ]);
      expect(buildContext(snap)).toContain('[1] TextView "Dijo \\"hola\\"" (clickable)');
    });
  });

  it('renders an empty screen as just the header', () => {
    expect(buildContext(snapshot('com.android.launcher', []))).toBe('app: com.android.launcher');
  });
});
