import { describe, expect, it } from 'vitest';

import type { Decision, Plan } from '../domain/types';
import type { AgentState, RunContext } from '../engine/types';
import type { SpeechPort, Utterance } from '../ports/types';
import { snapshot } from '../testing/snapshot-builder';
import { ACKNOWLEDGEMENTS, closingLine, narrate, narrationFor } from './narration';

const plan: Plan = { subGoals: [{ description: 'Abrir Display', doneWhen: 'Display visible' }] };
const ctx: RunContext = {
  goal: 'Activá el modo oscuro',
  plan,
  subGoalIndex: 0,
  steps: 1,
  replans: 0,
  memory: {},
  pauseRequested: false,
  history: [],
};
const screen = snapshot('com.android.settings', []);
const decision = (thought: string): Decision => ({
  thought,
  action: { kind: 'tap', target: { index: 1 } },
  expectation: {},
  irreversible: false,
});

const deciding: AgentState = { phase: 'deciding', snapshot: screen, ...ctx };
const atStep = (steps: number): AgentState => ({
  phase: 'acting',
  snapshot: screen,
  decision: decision('Toco Display'),
  ...ctx,
  steps,
});
const acting = (thought: string): AgentState => ({
  phase: 'acting',
  snapshot: screen,
  decision: decision(thought),
  ...ctx,
});
const failed = (reason: string): AgentState => ({ phase: 'failed', reason });

describe('narrationFor', () => {
  it('acknowledges the order once, as soon as the agent starts', () => {
    expect(narrationFor(undefined, { phase: 'planning', goal: 'x' }, 'Ya va.')).toEqual({
      text: 'Ya va.',
      priority: 'high',
      interrupt: false,
    });
    const again = narrationFor({ phase: 'planning', goal: 'x' }, { phase: 'planning', goal: 'x' });
    expect(again).toBeUndefined();
  });

  it('never narrates its steps: no thoughts, no changes of approach', () => {
    expect(narrationFor(deciding, acting('Entro a Display'))).toBeUndefined();
    const replanning: AgentState = { phase: 'replanning', reason: 'NoEffect', ...ctx };
    expect(narrationFor(acting('x'), replanning)).toBeUndefined();
  });

  it('on a long task, says once that it is still at it', () => {
    expect(narrationFor(deciding, atStep(3))).toBeUndefined();
    expect(narrationFor(deciding, atStep(4))?.text).toBe('Sigo, ya casi.');
    expect(narrationFor(deciding, atStep(5))).toBeUndefined();
  });

  it('says what the model wanted to tell the owner, once', () => {
    const said: AgentState = {
      ...deciding,
      history: [
        {
          thought: 'x',
          action: { kind: 'say', text: 'Encontré dos chats de Juan.' },
          result: 'ok',
        },
      ],
    } as AgentState;
    expect(narrationFor(deciding, said)).toMatchObject({ text: 'Encontré dos chats de Juan.' });
    expect(narrationFor(said, said)).toBeUndefined();
  });

  it('leaves the ending to the conversation: results, failures and stops are not narrated', () => {
    expect(narrationFor(deciding, { phase: 'done', summary: 'Listo, ya abrí WhatsApp.' })).toBe(
      undefined,
    );
    expect(narrationFor(deciding, failed('Proxy error: upstream_error (502)'))).toBeUndefined();
    expect(narrationFor(deciding, { phase: 'aborted' })).toBeUndefined();
  });

  it('says when it is paused', () => {
    const paused: AgentState = {
      phase: 'paused',
      snapshot: screen,
      decision: decision('x'),
      ...ctx,
    };
    expect(narrationFor(deciding, paused)?.text).toBe('En pausa.');
  });
});

describe('closingLine', () => {
  it('ends with what the agent would tell the owner', () => {
    expect(closingLine({ phase: 'done', summary: 'Listo, ya abrí WhatsApp.' })).toBe(
      'Listo, ya abrí WhatsApp.',
    );
    expect(
      closingLine({ phase: 'done', summary: 'x', reply: 'Juan te escribió: llega a las ocho.' }),
    ).toBe('Juan te escribió: llega a las ocho.');
    expect(closingLine({ phase: 'done', summary: 'Nothing to do' })).toBe(
      'Ya estaba hecho, no tuve que tocar nada.',
    );
    expect(closingLine({ phase: 'aborted' })).toBe('Frené.');
    expect(closingLine(deciding)).toBeUndefined();
  });

  it.each([
    ['Owner said no: Activo el modo oscuro', 'No lo hice porque me dijiste que no.'],
    [
      'Replan budget exceeded: NoEffect',
      'No pude terminar: lo intenté de varias formas y no funcionó.',
    ],
    ['Step budget exceeded (40)', 'Frené porque me estaba llevando demasiados pasos.'],
    ['Proxy error: quota_exceeded (429)', 'Se terminó la cuota de hoy. Mañana puedo seguir.'],
    [
      'Proxy error: rate_limited (429)',
      'Me pediste muchas cosas seguidas. Esperá un minuto y probá de nuevo.',
    ],
    ['Proxy error: network_error: offline', 'No tengo conexión a internet.'],
    ['Proxy error: upstream_error (502)', 'El servicio no respondió. Probá de nuevo en un rato.'],
    ['Proxy error: not_signed_in', 'Necesito que canjees una invitación en la app.'],
    ['Invalid decision after 2 attempts: x', 'Me confundí y no supe cómo seguir.'],
    ['WhatsApp no está instalado', 'No pude: WhatsApp no está instalado'],
  ])('explains the failure "%s" in plain words', (reason, text) => {
    expect(closingLine(failed(reason))).toBe(text);
  });
});

describe('narrate', () => {
  function fakeSpeech() {
    const said: Utterance[] = [];
    const speech: SpeechPort = {
      speak: (utterance) => {
        said.push(utterance);
        return Promise.resolve();
      },
      stop: () => undefined,
    };
    return { speech, said };
  }

  it('says only the acknowledgement on a plain task, varying it from one order to the next', () => {
    const { speech, said } = fakeSpeech();
    for (let run = 0; run < 2; run += 1) {
      const listener = narrate(speech, run);
      listener({ phase: 'planning', goal: 'x' });
      listener({ phase: 'planning', goal: 'x', snapshot: screen });
      listener(deciding);
      listener(acting('Entro a Display'));
      listener({ phase: 'done', summary: 'Listo.' });
    }
    expect(said.map((u) => u.text)).toEqual([ACKNOWLEDGEMENTS[0], ACKNOWLEDGEMENTS[1]]);
  });
});
