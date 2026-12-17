import { describe, expect, it } from 'vitest';

import type { StepRecord } from '../domain/types';
import { decisionPrompt, planPrompt } from './prompts';

const CONTEXT = 'app: com.android.settings\n[26] Button "Display" (clickable)';
const BASE_PLAN = {
  goal: 'Entrá a Pantalla en Ajustes',
  context: CONTEXT,
  memory: {},
  history: [],
};

const HISTORY: StepRecord[] = [
  {
    thought: 'Abro Ajustes',
    action: { kind: 'launchApp', packageName: 'com.android.settings' },
    result: 'ok',
  },
  {
    thought: 'Entro a Display',
    screen: 'Ajustes',
    action: { kind: 'tap', target: { index: 26 } },
    target: 'Display',
    result: 'ok',
  },
  {
    thought: 'Entro a Dark theme',
    action: { kind: 'tap', target: { index: 5 } },
    target: 'Dark theme',
    result: 'unverified',
    detail: 'TextNotFound: "Display"',
  },
  {
    thought: 'Busco',
    action: { kind: 'type', target: { index: 3 }, text: 'brillo' },
    target: 'Search',
    result: 'failed',
    detail: 'node gone',
  },
  {
    thought: 'Activo el tema',
    action: { kind: 'tap', target: { index: 7 } },
    target: 'Use Dark theme',
    result: 'rejected',
  },
  { thought: 'Bajo', action: { kind: 'scroll', direction: 'down' }, result: 'ok' },
  {
    thought: 'Listo',
    action: { kind: 'completeSubGoal', summary: 'Estoy en Display' },
    result: 'ok',
  },
];

describe('planPrompt', () => {
  it('states the goal and asks for verifiable sub-goals', () => {
    const { system, user } = planPrompt(BASE_PLAN);
    expect(user).toContain('Entrá a Pantalla en Ajustes');
    expect(system).toMatch(/doneWhen/);
    expect(system).toMatch(/Rioplatense Spanish/);
    expect(user).not.toMatch(/previous plan failed/i);
    // The device language may differ from the goal's (e.g. Spanish goal, English system UI).
    expect(system).toMatch(/device may use a different language/i);
  });

  it('includes why it is replanning and what is already remembered', () => {
    const { user } = planPrompt({
      ...BASE_PLAN,
      replanReason: 'The tap had no visible effect',
      memory: { precio: '$ 10.000' },
    });
    expect(user).toMatch(/previous plan failed/i);
    expect(user).toContain('The tap had no visible effect');
    expect(user).toContain('precio: $ 10.000');
  });
});

describe('planPrompt: where the plan starts', () => {
  it('shows the current screen and asks to skip what is already done', () => {
    const { system, user } = planPrompt(BASE_PLAN);
    expect(user).toContain(`Current screen:\n${CONTEXT}`);
    expect(system).toMatch(/start from the current screen/i);
    expect(user).toMatch(/recent steps: \(none\)/i);
  });

  it('knows volume, flashlight and status are one direct step, not a trip through Settings', () => {
    const { system } = planPrompt(BASE_PLAN);
    expect(system).toMatch(/single sub-goal: never plan to open Settings/);
    expect(system).toMatch(/open its settings page directly/);
  });

  it('tells the planner what was already tried', () => {
    const { user } = planPrompt({ ...BASE_PLAN, history: HISTORY });
    expect(user).toContain('3. tap "Dark theme" → not verified (TextNotFound: "Display")');
  });

  it('never plans again an action the owner rejected', () => {
    const { system } = planPrompt(BASE_PLAN);
    expect(system).toMatch(/never plan .*rejected/i);
  });
});

describe('decisionPrompt', () => {
  const request = {
    goal: 'Entrá a Pantalla en Ajustes',
    subGoal: { description: 'Abrir Pantalla', doneWhen: 'Se ve el título Pantalla' },
    context: CONTEXT,
    memory: {},
    history: [],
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

  it('tells questions from tasks and lets the model talk to the owner', () => {
    const { system } = decisionPrompt(request);
    // A question about the screen is answered, not acted upon.
    expect(system).toMatch(/answer: .*question/i);
    expect(system).toMatch(/askUser: .*ambiguous/i);
    expect(system).toMatch(/say: /);
    // Replies are heard, not read.
    expect(system).toMatch(/spoken/i);
  });

  it('shows what the owner answered in the recent steps', () => {
    const { user } = decisionPrompt({
      ...request,
      history: [
        {
          thought: 'Pregunto',
          action: { kind: 'askUser', text: '¿A cuál Juan?' },
          result: 'ok',
          detail: 'al del trabajo',
        },
        {
          thought: 'Pregunto',
          action: { kind: 'askUser', text: '¿Le mando audio?' },
          result: 'unverified',
          detail: 'no answer',
        },
      ],
    });
    expect(user).toContain('1. askUser "¿A cuál Juan?" → the owner said "al del trabajo"');
    expect(user).toContain('2. askUser "¿Le mando audio?" → no answer');
  });

  it('ends a task with what a person would say, never a log of the steps', () => {
    const { system } = decisionPrompt(request);
    expect(system).toMatch(/completeSubGoal: note with what you would tell the owner/);
    expect(system).toMatch(/Listo, ya abrí WhatsApp/);
    expect(system).toMatch(/never describe the steps/i);
  });

  it('sends text messages by typing them, never by recording audio unless asked', () => {
    const { system } = decisionPrompt(request);
    expect(system).toMatch(/type it into the message field/i);
    expect(system).toMatch(/never use the voice message/i);
  });

  it('closes apps by going home, never by stopping them in Settings', () => {
    const { system } = decisionPrompt(request);
    expect(system).toMatch(/close an app.*home/i);
    expect(system).toMatch(/never force stop/i);
  });

  it('knows chat lists put pinned chats on top and that a chat with yourself is not received', () => {
    const { system } = decisionPrompt(request);
    expect(system).toMatch(/pinned.*regardless of (their )?date/i);
    expect(system).toMatch(/chat with the owner themself/i);
  });

  it('checks leaving an app by the app, not by a word that may also be on the next screen', () => {
    expect(decisionPrompt(request).system).toMatch(/leav.*app.*inApp or screenChanges/i);
  });

  it('changes phone settings through Android, never through the quick settings shade', () => {
    const { system } = decisionPrompt(request);
    expect(system).toMatch(/openApp: text/);
    expect(system).toMatch(/openSettings: value with the page/);
    expect(system).toMatch(/setVolume: value with the stream/);
    expect(system).toMatch(/flashlight: value on or off/);
    expect(system).toMatch(/deviceStatus/);
    expect(system).toMatch(/never pull down the notification shade/i);
  });

  it('warns before cutting the internet connection the agent itself needs', () => {
    expect(decisionPrompt(request).system).toMatch(/without internet/i);
  });

  it('reminds the model it can open any app without an icon on screen', () => {
    // Evals: the model gave up on the launcher because "there is no Settings icon".
    expect(decisionPrompt(request).system).toMatch(/launchApp.*no icon/i);
  });

  it('asks for expectation texts copied from the screen, in its language', () => {
    // Evals: the model expected "Ajustes" on an English Settings screen and failed verification.
    const { system } = decisionPrompt(request);
    expect(system).toMatch(/textAppears.*exactly as .*screen/i);
    expect(system).toMatch(/language of the screen/i);
  });

  it('respects a rejection: never propose it again, and fail if the goal needs it', () => {
    // Evals: after a "no" the model kept proposing the same switch until the budget ran out.
    const { system } = decisionPrompt(request);
    expect(system).toMatch(/rejected by the owner.*never propose it again/i);
    expect(system).toMatch(/fail.*because the owner said no/i);
  });
});

describe('decisionPrompt: recent steps', () => {
  const request = {
    goal: 'g',
    subGoal: { description: 's', doneWhen: 'd' },
    context: CONTEXT,
    memory: {},
    history: HISTORY,
  };

  it('lists what the agent just did and how each step went, oldest first', () => {
    const { user } = decisionPrompt(request);
    expect(user).toContain(
      [
        'Recent steps (oldest first):',
        '1. launchApp com.android.settings → ok',
        '2. (en Ajustes) tap "Display" → ok',
        '3. tap "Dark theme" → not verified (TextNotFound: "Display")',
        '4. type "Search" text "brillo" → failed (node gone)',
        '5. tap "Use Dark theme" → rejected by the owner',
        '6. scroll down → ok',
        '7. completeSubGoal: Estoy en Display → ok',
      ].join('\n'),
    );
  });

  it('tells the model to learn from them instead of looping', () => {
    const { system } = decisionPrompt(request);
    expect(system).toMatch(/recent steps/i);
    expect(system).toMatch(/do not retry .*failed or was not verified/i);
    // Apps often hide screen titles (Settings sub-pages never expose them).
    expect(system).toMatch(/screen: where you are/i);
    expect(system).toMatch(/failed/);
  });

  it('shows system actions with what Android answered', () => {
    const system: StepRecord[] = [
      {
        thought: 'Abro',
        action: { kind: 'openApp', name: 'Calculadora' },
        result: 'ok',
        detail: 'opened "Calculadora"',
      },
      { thought: 'Wi-Fi', action: { kind: 'openSettings', page: 'wifi' }, result: 'ok' },
      {
        thought: 'Volumen',
        action: { kind: 'setVolume', stream: 'media', level: 60 },
        result: 'ok',
        detail: 'media volume is now 60%',
      },
      {
        thought: 'Más',
        action: { kind: 'setVolume', stream: 'ring', direction: 'up' },
        result: 'ok',
      },
      {
        thought: 'Linterna',
        action: { kind: 'flashlight', on: true },
        result: 'failed',
        detail: 'no flash',
      },
      { thought: 'Estado', action: { kind: 'deviceStatus' }, result: 'ok', detail: 'battery 80%' },
    ];
    expect(decisionPrompt({ ...request, history: system }).user).toContain(
      [
        '1. openApp "Calculadora" → ok: opened "Calculadora"',
        '2. openSettings wifi → ok',
        '3. setVolume media 60% → ok: media volume is now 60%',
        '4. setVolume ring up → ok',
        '5. flashlight on → failed (no flash)',
        '6. deviceStatus → ok: battery 80%',
      ].join('\n'),
    );
  });

  it('says so when there are none', () => {
    expect(decisionPrompt({ ...request, history: [] }).user).toMatch(/recent steps: \(none\)/i);
  });
});
