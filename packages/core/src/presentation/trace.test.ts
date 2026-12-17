import { describe, expect, it } from 'vitest';

import type { AgentState, RunContext } from '../engine/types';
import { snapshot } from '../testing/snapshot-builder';
import { traceLine } from './trace';

const ctx: RunContext = {
  goal: 'Mandale a mamá que llego tarde',
  plan: { subGoals: [] },
  subGoalIndex: 0,
  steps: 1,
  replans: 0,
  memory: {},
  pauseRequested: false,
  history: [],
};
const screen = snapshot('com.whatsapp', []);

describe('traceLine', () => {
  it('shows the phase, the kind of action and its [n], never what is typed or thought', () => {
    const state: AgentState = {
      phase: 'acting',
      snapshot: screen,
      decision: {
        thought: 'Escribo "llego tarde" a mamá',
        action: { kind: 'type', target: { index: 54 }, text: 'llego tarde', submit: false },
        expectation: {},
        irreversible: false,
      },
      ...ctx,
    };
    expect(traceLine(state)).toBe('acting: type [54]');
  });

  it.each([
    ['User rejected: Toco Send para mandar "llego tarde"', 'replanning: User rejected'],
    ['TextNotFound: Expected text not on screen: "llego tarde"', 'replanning: TextNotFound'],
    ['No encontré a mamá en los chats', 'replanning: (model reason)'],
  ])('keeps only the kind of a replanning reason ("%s")', (reason, line) => {
    expect(traceLine({ phase: 'replanning', reason, ...ctx })).toBe(line);
  });

  it('keeps proxy errors whole: they carry codes, not content', () => {
    expect(traceLine({ phase: 'failed', reason: 'Proxy error: upstream_error (502)' })).toBe(
      'failed: Proxy error: upstream_error (502)',
    );
    expect(traceLine({ phase: 'failed', reason: 'Owner said no: Mando "hola"' })).toBe(
      'failed: Owner said no',
    );
  });

  it('names the phases worth following and skips the rest', () => {
    expect(traceLine({ phase: 'done', summary: 'Listo, le avisé a tu mamá.' })).toBe('done');
    expect(traceLine({ phase: 'planning', goal: 'x' })).toBe('planning');
    expect(traceLine({ phase: 'observing', ...ctx })).toBeUndefined();
  });
});
