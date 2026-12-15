import { describe, expect, it } from 'vitest';

import { type UiSnapshot, parseUiSnapshot, uiSnapshotJsonSchema } from './ui-snapshot';

const flags = {
  clickable: false,
  longClickable: false,
  scrollable: false,
  editable: false,
  checkable: false,
  checked: false,
  focused: false,
  selected: false,
  enabled: true,
  password: false,
};

function validSnapshot(): UiSnapshot {
  return {
    id: 'snap-1',
    capturedAt: 1_797_353_810_816,
    packageName: 'com.android.settings',
    screen: { width: 1080, height: 2460 },
    nodes: [
      {
        index: 1,
        key: 'k-root',
        role: 'RecyclerView',
        bounds: { left: 0, top: 270, right: 1080, bottom: 2340 },
        flags: { ...flags, scrollable: true },
      },
      {
        index: 2,
        key: 'k-dark',
        parent: 1,
        role: 'Switch',
        text: 'Dark theme',
        resourceId: 'android:id/switch_widget',
        bounds: { left: 880, top: 1730, right: 1040, bottom: 1810 },
        flags: { ...flags, clickable: true, checkable: true, checked: true },
      },
    ],
  };
}

/** Returns a valid snapshot whose node at `position` has `patch` applied. */
const patchNode = (position: number, patch: Partial<UiSnapshot['nodes'][number]>): UiSnapshot => {
  const snap = validSnapshot();
  return { ...snap, nodes: snap.nodes.map((n, i) => (i === position ? { ...n, ...patch } : n)) };
};

const failsWith = (input: unknown, message: RegExp) => {
  const result = parseUiSnapshot(input);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toMatch(message);
};

describe('parseUiSnapshot', () => {
  it('accepts a valid snapshot and returns it typed', () => {
    const input = validSnapshot();
    const result = parseUiSnapshot(input);
    expect(result).toEqual({ ok: true, value: input });
  });

  it('accepts a snapshot with no nodes (e.g. a blank or secure screen)', () => {
    expect(parseUiSnapshot({ ...validSnapshot(), nodes: [] }).ok).toBe(true);
  });

  it('rejects duplicate node indexes', () => {
    failsWith(patchNode(1, { index: 1 }), /duplicate node index 1/);
  });

  it('rejects indexes that are not positive integers', () => {
    failsWith(patchNode(0, { index: 0 }), /index/);
  });

  it('rejects negative coordinates', () => {
    failsWith(patchNode(0, { bounds: { left: -5, top: 0, right: 10, bottom: 10 } }), /bounds/);
  });

  it('rejects inverted bounds', () => {
    const inverted = patchNode(0, { bounds: { left: 100, top: 0, right: 50, bottom: 10 } });
    failsWith(inverted, /inverted bounds on node 1/);
  });

  it('rejects a parent that does not exist in the snapshot', () => {
    failsWith(patchNode(1, { parent: 99 }), /node 2 references unknown parent 99/);
  });

  it('rejects a node that is its own parent', () => {
    failsWith(patchNode(1, { parent: 2 }), /node 2 is its own parent/);
  });

  it('rejects unknown fields (anti-corruption layer: native must match the contract)', () => {
    failsWith({ ...validSnapshot(), extra: true }, /extra/);
  });

  it('rejects non-objects without throwing', () => {
    failsWith(null, /expected object/i);
    failsWith('snapshot', /expected object/i);
  });
});

describe('uiSnapshotJsonSchema', () => {
  it('exports a JSON Schema the Kotlin side can validate against', () => {
    expect(uiSnapshotJsonSchema).toMatchObject({
      type: 'object',
      required: expect.arrayContaining(['id', 'capturedAt', 'packageName', 'screen', 'nodes']),
      additionalProperties: false,
    });
  });
});
