import { describe, expect, it } from 'vitest';

import type { Decision, Plan } from '../domain/types';
import type { AgentState, RunContext } from '../engine/types';
import type { SpeechPort, Utterance } from '../ports/types';
import { snapshot } from '../testing/snapshot-builder';
import { narrate, narrationFor } from './narration';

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
const acting = (thought: string): AgentState => ({
  phase: 'acting',
  snapshot: screen,
  decision: decision(thought),
  ...ctx,
});
const failed = (reason: string): AgentState => ({ phase: 'failed', reason });

describe('narrationFor', () => {
  it('acknowledges the order as soon as the agent starts', () => {
    expect(narrationFor(undefined, { phase: 'planning', goal: 'x' }, 'minimal')).toEqual({
      text: 'Dale.',
      priority: 'normal',
      interrupt: false,
    });
    // Capturing the screen keeps it in "planning": the acknowledgement is said once.
    const before: AgentState = { phase: 'planning', goal: 'x' };
    expect(narrationFor(before, { ...before, snapshot: screen }, 'normal')).toBeUndefined();
  });

  it('says what it is about to do, in the model own words, from the normal level up', () => {
    expect(narrationFor(deciding, acting('Entro a Display'), 'normal')).toEqual({
      text: 'Entro a Display',
      priority: 'normal',
      interrupt: false,
    });
    expect(narrationFor(deciding, acting('Entro a Display'), 'minimal')).toBeUndefined();
    expect(narrationFor(deciding, acting('  '), 'normal')).toBeUndefined();
  });

  it('warns about a change of approach, but not after the owner said no', () => {
    const replanning = (reason: string): AgentState => ({
      phase: 'replanning',
      reason,
      ...ctx,
    });
    expect(narrationFor(deciding, replanning('NoEffect: nothing changed'), 'normal')?.text).toBe(
      'No salió como esperaba. Pruebo de otra forma.',
    );
    expect(narrationFor(deciding, replanning('User rejected: Envío'), 'normal')).toBeUndefined();
    expect(narrationFor(deciding, replanning('NoEffect'), 'minimal')).toBeUndefined();
  });

  it('always reports the result, with high priority', () => {
    expect(
      narrationFor(deciding, { phase: 'done', summary: 'Modo oscuro activado' }, 'minimal'),
    ).toEqual({
      text: 'Listo. Modo oscuro activado',
      priority: 'high',
      interrupt: false,
    });
  });

  it('speaks the reply to a question by itself, without "Listo."', () => {
    expect(
      narrationFor(
        deciding,
        { phase: 'done', summary: 'x', reply: 'Estás en Ajustes.' },
        'minimal',
      ),
    ).toEqual({ text: 'Estás en Ajustes.', priority: 'high', interrupt: false });
  });

  it('says what the model wanted to tell the owner, once', () => {
    const said: AgentState = {
      ...deciding,
      history: [
        { thought: 'x', action: { kind: 'say', text: 'Encontré dos Juan.' }, result: 'ok' },
      ],
    } as AgentState;
    expect(narrationFor(deciding, said, 'minimal')).toEqual({
      text: 'Encontré dos Juan.',
      priority: 'high',
      interrupt: false,
    });
    // The same history seen again (e.g. after a capture) is not said twice.
    expect(narrationFor(said, { ...said }, 'minimal')).toBeUndefined();
  });

  it('stops talking at once when stopped', () => {
    expect(narrationFor(acting('x'), { phase: 'aborted' }, 'minimal')).toEqual({
      text: 'Frené.',
      priority: 'high',
      interrupt: true,
    });
  });

  it('says when it is paused', () => {
    const paused: AgentState = {
      phase: 'paused',
      snapshot: screen,
      decision: decision('x'),
      ...ctx,
    };
    expect(narrationFor(deciding, paused, 'minimal')?.text).toBe('En pausa.');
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
    expect(narrationFor(deciding, failed(reason), 'minimal')).toEqual({
      text,
      priority: 'high',
      interrupt: false,
    });
  });

  it('stays quiet on internal phases', () => {
    expect(narrationFor(acting('x'), { phase: 'observing', ...ctx }, 'detailed')).toBeUndefined();
  });
});

describe('narrate', () => {
  function fakeSpeech() {
    const said: Utterance[] = [];
    const speech: SpeechPort = {
      speak: (utterance) => {
        said.push(utterance);
      },
      stop: () => {
        said.push({ text: '<stop>', priority: 'high', interrupt: true });
      },
    };
    return { speech, said };
  }

  it('speaks each transition that has something to say, remembering the previous state', () => {
    const { speech, said } = fakeSpeech();
    const listener = narrate(speech, 'normal');
    listener({ phase: 'planning', goal: 'x' });
    listener({ phase: 'planning', goal: 'x', snapshot: screen });
    listener(deciding);
    listener(acting('Entro a Display'));
    listener({ phase: 'done', summary: 'En Display' });
    expect(said.map((u) => u.text)).toEqual(['Dale.', 'Entro a Display', 'Listo. En Display']);
  });
});
