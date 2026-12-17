import type { Result } from '@baqueano/protocol';
import { z } from 'zod';

import {
  type AgentAction,
  type Decision,
  type Expectation,
  type Plan,
  SETTINGS_PAGES,
  VOLUME_STREAMS,
} from '../domain/types';

/**
 * What the model must return, in a deliberately portable shape: every property is required and
 * optional values are `null`, with no unions or length limits. That is the subset every
 * provider's strict structured-output mode accepts. The mapping below turns it into domain types
 * and enforces what the schema cannot express (fields required per action kind).
 */

const MAX_SUB_GOALS = 8;
const MAX_THOUGHT = 120;
const MAX_SCREEN = 60;
const MIN_WAIT_MS = 100;
const MAX_WAIT_MS = 10_000;

const planOutput = z.strictObject({
  subGoals: z.array(z.strictObject({ description: z.string(), doneWhen: z.string() })),
});

const actionKinds = [
  'tap',
  'type',
  'scroll',
  'back',
  'home',
  'launchApp',
  'openApp',
  'openSettings',
  'setVolume',
  'flashlight',
  'deviceStatus',
  'wait',
  'remember',
  'completeSubGoal',
  'fail',
  'answer',
  'say',
  'askUser',
] as const;

const decisionOutput = z.strictObject({
  /**
   * Where the agent is, deduced before acting. First on purpose: models emit properties in
   * schema order, so it orients itself before choosing an action.
   */
  screen: z.string(),
  /** One short sentence in Rioplatense Spanish, shown in the overlay. */
  thought: z.string(),
  action: z.strictObject({
    kind: z.enum(actionKinds),
    /** `[n]` index of the node to act on. */
    target: z.number().int().nullable(),
    text: z.string().nullable(),
    /** For `type`: press enter/search after typing. */
    submit: z.boolean().nullable(),
    direction: z.enum(['up', 'down', 'left', 'right']).nullable(),
    packageName: z.string().nullable(),
    ms: z.number().int().nullable(),
    key: z.string().nullable(),
    value: z.string().nullable(),
    /** Summary for `completeSubGoal`, reason for `fail`. */
    note: z.string().nullable(),
    /** Volume in percent. */
    level: z.number().int().nullable(),
  }),
  expectation: z.strictObject({
    inApp: z.string().nullable(),
    screenChanges: z.boolean().nullable(),
    textAppears: z.string().nullable(),
    textDisappears: z.string().nullable(),
  }),
  irreversible: z.boolean(),
});

type JsonSchemaObject = Record<string, unknown> & { type: 'object' };

const toJsonSchema = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { target: 'draft-7' }) as JsonSchemaObject;

export const planJsonSchema = toJsonSchema(planOutput);
export const decisionJsonSchema = toJsonSchema(decisionOutput);

function describeIssues(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
}

export function toPlan(raw: unknown): Result<Plan, string> {
  const parsed = planOutput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: describeIssues(parsed.error) };
  const { subGoals } = parsed.data;
  if (subGoals.length === 0) return { ok: false, error: 'subGoals: the plan is empty' };
  if (subGoals.length > MAX_SUB_GOALS) {
    return { ok: false, error: `subGoals: at most ${MAX_SUB_GOALS} sub-goals` };
  }
  return { ok: true, value: { subGoals } };
}

type RawAction = z.infer<typeof decisionOutput>['action'];

function missing(kind: string, field: string): Result<AgentAction, string> {
  return { ok: false, error: `action.${field} is required for ${kind}` };
}

function toAction(a: RawAction): Result<AgentAction, string> {
  const ok = (action: AgentAction): Result<AgentAction, string> => ({ ok: true, value: action });
  const filled = (s: string | null): s is string => s !== null && s.trim() !== '';

  switch (a.kind) {
    case 'tap':
      return a.target === null
        ? missing(a.kind, 'target')
        : ok({ kind: 'tap', target: { index: a.target } });
    case 'type': {
      if (a.target === null) return missing(a.kind, 'target');
      if (a.text === null) return missing(a.kind, 'text');
      const action: AgentAction = { kind: 'type', target: { index: a.target }, text: a.text };
      return ok(a.submit === null ? action : { ...action, submit: a.submit });
    }
    case 'scroll':
      if (a.direction === null) return missing(a.kind, 'direction');
      return ok(
        a.target === null
          ? { kind: 'scroll', direction: a.direction }
          : { kind: 'scroll', direction: a.direction, target: { index: a.target } },
      );
    case 'back':
    case 'home':
      return ok({ kind: a.kind });
    case 'launchApp':
      return filled(a.packageName)
        ? ok({ kind: 'launchApp', packageName: a.packageName })
        : missing(a.kind, 'packageName');
    case 'openApp':
      return filled(a.text)
        ? ok({ kind: 'openApp', name: a.text.trim() })
        : missing(a.kind, 'text');
    case 'openSettings': {
      const page = SETTINGS_PAGES.find((p) => p === a.value?.trim());
      return page ? ok({ kind: 'openSettings', page }) : missing(a.kind, 'value (a settings page)');
    }
    case 'setVolume': {
      const stream = VOLUME_STREAMS.find((v) => v === a.value?.trim());
      if (!stream) return missing(a.kind, 'value (a volume stream)');
      if (a.level !== null) {
        return ok({ kind: 'setVolume', stream, level: Math.min(100, Math.max(0, a.level)) });
      }
      return a.direction === 'up' || a.direction === 'down'
        ? ok({ kind: 'setVolume', stream, direction: a.direction })
        : missing(a.kind, 'level (or direction up/down)');
    }
    case 'flashlight': {
      const on = a.value?.trim();
      return on === 'on' || on === 'off'
        ? ok({ kind: 'flashlight', on: on === 'on' })
        : missing(a.kind, 'value (on or off)');
    }
    case 'deviceStatus':
      return ok({ kind: 'deviceStatus' });
    case 'wait':
      return a.ms === null
        ? missing(a.kind, 'ms')
        : ok({ kind: 'wait', ms: Math.min(MAX_WAIT_MS, Math.max(MIN_WAIT_MS, a.ms)) });
    case 'remember':
      if (!filled(a.key)) return missing(a.kind, 'key');
      return a.value === null
        ? missing(a.kind, 'value')
        : ok({ kind: 'remember', key: a.key, value: a.value });
    case 'completeSubGoal':
      return filled(a.note)
        ? ok({ kind: 'completeSubGoal', summary: a.note })
        : missing(a.kind, 'note');
    case 'fail':
      return filled(a.note) ? ok({ kind: 'fail', reason: a.note }) : missing(a.kind, 'note');
    case 'answer':
    case 'say':
    case 'askUser':
      return filled(a.text) ? ok({ kind: a.kind, text: a.text.trim() }) : missing(a.kind, 'text');
  }
}

function toExpectation(raw: z.infer<typeof decisionOutput>['expectation']): Expectation {
  const expectation: Expectation = {};
  if (raw.inApp !== null) expectation.inApp = raw.inApp;
  if (raw.screenChanges !== null) expectation.screenChanges = raw.screenChanges;
  if (raw.textAppears !== null) expectation.textAppears = raw.textAppears;
  if (raw.textDisappears !== null) expectation.textDisappears = raw.textDisappears;
  return expectation;
}

function shorten(text: string, max: number): string {
  const trimmed = text.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

export function toDecision(raw: unknown): Result<Decision, string> {
  const parsed = decisionOutput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: describeIssues(parsed.error) };
  const action = toAction(parsed.data.action);
  if (!action.ok) return action;
  const decision: Decision = {
    thought: shorten(parsed.data.thought, MAX_THOUGHT),
    action: action.value,
    expectation: toExpectation(parsed.data.expectation),
    irreversible: parsed.data.irreversible,
  };
  const screen = shorten(parsed.data.screen, MAX_SCREEN);
  return { ok: true, value: screen ? { screen, ...decision } : decision };
}
