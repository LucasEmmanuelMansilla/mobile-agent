import { describe, expect, it } from 'vitest';

import { decisionJsonSchema, planJsonSchema, toDecision, toPlan } from './wire';

const NO_ACTION_FIELDS = {
  target: null,
  text: null,
  submit: null,
  direction: null,
  packageName: null,
  ms: null,
  key: null,
  value: null,
  note: null,
  level: null,
};
const NO_EXPECTATION = {
  inApp: null,
  screenChanges: null,
  textAppears: null,
  textDisappears: null,
};

function raw(action: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    screen: 'Ajustes › menú principal',
    thought: 'Entro a Pantalla',
    action: { ...NO_ACTION_FIELDS, ...action },
    expectation: { ...NO_EXPECTATION, screenChanges: true },
    irreversible: false,
    ...extra,
  };
}

describe('JSON schemas sent to the model', () => {
  it('asks for the current screen before anything else, so the model orients itself first', () => {
    expect(Object.keys(decisionJsonSchema.properties as object)[0]).toBe('screen');
  });

  it("stay within the providers' limit of 16 nullable (union) properties", () => {
    let unions = 0;
    const visit = (node: unknown): void => {
      if (typeof node !== 'object' || node === null) return;
      const obj = node as Record<string, unknown>;
      if (Array.isArray(obj.anyOf) || (Array.isArray(obj.type) && obj.type.includes('null'))) {
        unions += 1;
      }
      Object.values(obj).forEach(visit);
    };
    visit(decisionJsonSchema);
    expect(unions).toBeGreaterThan(0);
    expect(unions).toBeLessThanOrEqual(16);
  });

  it('are strict objects whose every property is required (portable structured output)', () => {
    for (const schema of [planJsonSchema, decisionJsonSchema]) {
      expect(schema.type).toBe('object');
      const visit = (node: unknown): void => {
        if (typeof node !== 'object' || node === null) return;
        const obj = node as Record<string, unknown>;
        if (obj.type === 'object') {
          expect(obj.additionalProperties).toBe(false);
          expect([...(obj.required as string[])].sort()).toEqual(
            Object.keys(obj.properties as object).sort(),
          );
        }
        Object.values(obj).forEach(visit);
      };
      visit(schema);
    }
  });
});

describe('toPlan', () => {
  it('maps sub-goals', () => {
    const result = toPlan({
      subGoals: [{ description: 'Abrir Ajustes', doneWhen: 'Se ve la lista de Ajustes' }],
    });
    expect(result).toEqual({
      ok: true,
      value: {
        subGoals: [{ description: 'Abrir Ajustes', doneWhen: 'Se ve la lista de Ajustes' }],
      },
    });
  });

  it('rejects empty plans and malformed output', () => {
    expect(toPlan({ subGoals: [] }).ok).toBe(false);
    expect(toPlan({ steps: [] }).ok).toBe(false);
    expect(toPlan('nope').ok).toBe(false);
  });

  it('rejects plans that are too long', () => {
    const subGoal = { description: 'x', doneWhen: 'y' };
    expect(toPlan({ subGoals: Array.from({ length: 9 }, () => subGoal) }).ok).toBe(false);
  });
});

describe('toDecision', () => {
  it('maps a tap with its expectation, dropping null fields', () => {
    expect(toDecision(raw({ kind: 'tap', target: 26 }))).toEqual({
      ok: true,
      value: {
        screen: 'Ajustes › menú principal',
        thought: 'Entro a Pantalla',
        action: { kind: 'tap', target: { index: 26 } },
        expectation: { screenChanges: true },
        irreversible: false,
      },
    });
  });

  it.each([
    [
      { kind: 'type', target: 3, text: 'hola', submit: true },
      { kind: 'type', target: { index: 3 }, text: 'hola', submit: true },
    ],
    [
      { kind: 'type', target: 3, text: 'hola' },
      { kind: 'type', target: { index: 3 }, text: 'hola' },
    ],
    [
      { kind: 'scroll', direction: 'down' },
      { kind: 'scroll', direction: 'down' },
    ],
    [
      { kind: 'scroll', direction: 'up', target: 5 },
      { kind: 'scroll', direction: 'up', target: { index: 5 } },
    ],
    [{ kind: 'back' }, { kind: 'back' }],
    [{ kind: 'home' }, { kind: 'home' }],
    [
      { kind: 'launchApp', packageName: 'com.android.settings' },
      { kind: 'launchApp', packageName: 'com.android.settings' },
    ],
    [
      { kind: 'wait', ms: 1500 },
      { kind: 'wait', ms: 1500 },
    ],
    [
      { kind: 'remember', key: 'precio', value: '$ 10.000' },
      { kind: 'remember', key: 'precio', value: '$ 10.000' },
    ],
    [
      { kind: 'completeSubGoal', note: 'Estoy en Pantalla' },
      { kind: 'completeSubGoal', summary: 'Estoy en Pantalla' },
    ],
    [
      { kind: 'fail', note: 'No encuentro la opción' },
      { kind: 'fail', reason: 'No encuentro la opción' },
    ],
    [
      { kind: 'answer', text: 'Estás en Ajustes' },
      { kind: 'answer', text: 'Estás en Ajustes' },
    ],
    [
      { kind: 'say', text: 'Encontré dos Juan' },
      { kind: 'say', text: 'Encontré dos Juan' },
    ],
    [
      { kind: 'askUser', text: '¿A cuál Juan?' },
      { kind: 'askUser', text: '¿A cuál Juan?' },
    ],
  ])('maps %o', (action, expected) => {
    const result = toDecision(raw(action));
    expect(result.ok && result.value.action).toEqual(expected);
  });

  it.each([
    [{ kind: 'tap' }, /target/],
    [{ kind: 'type', target: 1 }, /text/],
    [{ kind: 'scroll' }, /direction/],
    [{ kind: 'launchApp' }, /packageName/],
    [{ kind: 'wait' }, /ms/],
    [{ kind: 'remember', key: 'k' }, /value/],
    [{ kind: 'completeSubGoal' }, /note/],
    [{ kind: 'fail', note: '' }, /note/],
    [{ kind: 'answer' }, /text/],
    [{ kind: 'say', text: '  ' }, /text/],
    [{ kind: 'askUser' }, /text/],
  ])('rejects %o when a required field is missing', (action, message) => {
    const result = toDecision(raw(action));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(message);
  });

  it('maps the system actions, done through Android instead of the screen', () => {
    const action = (fields: Record<string, unknown>) => {
      const result = toDecision(raw(fields));
      return result.ok ? result.value.action : result.error;
    };
    expect(action({ kind: 'openApp', text: ' Calculadora ' })).toEqual({
      kind: 'openApp',
      name: 'Calculadora',
    });
    expect(action({ kind: 'openSettings', value: 'wifi' })).toEqual({
      kind: 'openSettings',
      page: 'wifi',
    });
    expect(action({ kind: 'setVolume', value: 'media', level: 140 })).toEqual({
      kind: 'setVolume',
      stream: 'media',
      level: 100,
    });
    expect(action({ kind: 'setVolume', value: 'ring', direction: 'down' })).toEqual({
      kind: 'setVolume',
      stream: 'ring',
      direction: 'down',
    });
    expect(action({ kind: 'flashlight', value: 'on' })).toEqual({ kind: 'flashlight', on: true });
    expect(action({ kind: 'deviceStatus' })).toEqual({ kind: 'deviceStatus' });
  });

  it('rejects system actions without what they need', () => {
    const error = (fields: Record<string, unknown>) => {
      const result = toDecision(raw(fields));
      return result.ok ? 'ok' : result.error;
    };
    expect(error({ kind: 'openApp', text: '  ' })).toMatch(/text/);
    expect(error({ kind: 'openSettings', value: 'kitchen' })).toMatch(/settings page/);
    expect(error({ kind: 'setVolume', level: 50 })).toMatch(/volume stream/);
    expect(error({ kind: 'setVolume', value: 'media' })).toMatch(/level/);
    expect(error({ kind: 'setVolume', value: 'media', direction: 'left' })).toMatch(/level/);
    expect(error({ kind: 'flashlight', value: 'yes' })).toMatch(/on or off/);
  });

  it('clamps waits to a sane range', () => {
    const short = toDecision(raw({ kind: 'wait', ms: 1 }));
    const long = toDecision(raw({ kind: 'wait', ms: 600_000 }));
    expect(short.ok && short.value.action).toEqual({ kind: 'wait', ms: 100 });
    expect(long.ok && long.value.action).toEqual({ kind: 'wait', ms: 10_000 });
  });

  it('omits a blank screen and keeps a long one short', () => {
    const blank = toDecision(raw({ kind: 'back' }, { screen: '  ' }));
    expect(blank.ok && 'screen' in blank.value).toBe(false);
    const long = toDecision(raw({ kind: 'back' }, { screen: 'x'.repeat(200) }));
    expect(long.ok && long.value.screen?.length).toBe(60);
  });

  it('keeps the overlay thought short', () => {
    const result = toDecision(raw({ kind: 'back' }, { thought: 'x'.repeat(500) }));
    expect(result.ok && result.value.thought.length).toBe(120);
  });

  it('rejects output that does not match the schema', () => {
    expect(toDecision({ thought: 'x' }).ok).toBe(false);
    expect(toDecision(raw({ kind: 'teleport' })).ok).toBe(false);
  });
});
