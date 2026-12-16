import { describe, expect, it } from 'vitest';

import { decisionPrompt, planPrompt } from './prompts';

const CONTEXT = 'app: com.android.settings\n[26] Button "Display" (clickable)';

describe('planPrompt', () => {
  it('states the goal and asks for verifiable sub-goals', () => {
    const { system, user } = planPrompt({ goal: 'Entrá a Pantalla en Ajustes' });
    expect(user).toContain('Entrá a Pantalla en Ajustes');
    expect(system).toMatch(/doneWhen/);
    expect(system).toMatch(/Rioplatense Spanish/);
    expect(user).not.toMatch(/previous plan failed/i);
    // The device language may differ from the goal's (e.g. Spanish goal, English system UI).
    expect(system).toMatch(/device may use a different language/i);
  });

  it('includes why it is replanning and what is already remembered', () => {
    const { user } = planPrompt({
      goal: 'g',
      replanReason: 'The tap had no visible effect',
      memory: { precio: '$ 10.000' },
    });
    expect(user).toMatch(/previous plan failed/i);
    expect(user).toContain('The tap had no visible effect');
    expect(user).toContain('precio: $ 10.000');
  });
});

describe('decisionPrompt', () => {
  const request = {
    goal: 'Entrá a Pantalla en Ajustes',
    subGoal: { description: 'Abrir Pantalla', doneWhen: 'Se ve el título Pantalla' },
    context: CONTEXT,
    memory: {},
  };

  it('gives the model the goal, the current sub-goal and the screen', () => {
    const { user } = decisionPrompt(request);
    expect(user).toContain('Entrá a Pantalla en Ajustes');
    expect(user).toContain('Abrir Pantalla');
    expect(user).toContain('Se ve el título Pantalla');
    expect(user).toContain(CONTEXT);
    expect(user).toMatch(/memory: \(empty\)/i);
  });

  it('lists remembered values', () => {
    const { user } = decisionPrompt({ ...request, memory: { a: '1', b: '2' } });
    expect(user).toContain('a: 1');
    expect(user).toContain('b: 2');
  });

  it('spells out the rules that keep the agent safe and verifiable', () => {
    const { system } = decisionPrompt(request);
    expect(system).toMatch(/only.*\[n\]/i);
    expect(system).toMatch(/irreversible/);
    expect(system).toMatch(/password/i);
    expect(system).toMatch(/completeSubGoal/);
    expect(system).toMatch(/Rioplatense Spanish/);
    expect(system).toMatch(/first person/i);
  });
});
