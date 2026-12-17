import type { UiSnapshot } from '@baqueano/protocol';

import {
  type Decision,
  type DeviceAction,
  isSystemAction,
  type Plan,
  type StepRecord,
} from '../domain/types';
import { nodeLabel } from '../text/label';
import { normalizeText } from '../text/normalize';
import {
  type AgentEffect,
  type AgentEvent,
  type AgentState,
  type EngineConfig,
  MAX_HISTORY,
  type RunContext,
  type Transition,
} from './types';

type ActiveState = Extract<AgentState, RunContext>;

const isTerminal = (state: AgentState) =>
  state.phase === 'done' || state.phase === 'failed' || state.phase === 'aborted';

const hasRunContext = (state: AgentState): state is ActiveState => 'plan' in state;

const stay = (state: AgentState): Transition => ({ state, effects: [] });
const go = (state: AgentState, ...effects: AgentEffect[]): Transition => ({ state, effects });
const fail = (reason: string): Transition => stay({ phase: 'failed', reason });

function contextOf(state: RunContext): RunContext {
  const { goal, plan, subGoalIndex, steps, replans, memory, pauseRequested, history } = state;
  return { goal, plan, subGoalIndex, steps, replans, memory, pauseRequested, history };
}

/** How the node an action targets is named on `snapshot` ('' when there is none). */
function targetLabel(action: Decision['action'], snapshot: UiSnapshot): string {
  const index = 'target' in action ? action.target?.index : undefined;
  const node = snapshot.nodes.find((n) => n.index === index);
  if (!node) return '';
  // An empty field is known by its hint ("Mensaje"), which is how the owner would name it too.
  return nodeLabel(node, snapshot) || normalizeText(node.hint);
}

/**
 * The rejected step `decision` would repeat: same kind on the same element (by label, since
 * indices change between screens), same app, same text and same direction.
 */
function repeatedRejection(
  history: readonly StepRecord[],
  decision: Decision,
  snapshot: UiSnapshot,
): StepRecord | undefined {
  const { action } = decision;
  const label = targetLabel(action, snapshot);
  return history.find((step) => {
    const previous = step.action;
    if (step.result !== 'rejected' || previous.kind !== action.kind) return false;
    if ((step.target ?? '') !== label) return false;
    if (previous.kind === 'launchApp' && action.kind === 'launchApp') {
      return previous.packageName === action.packageName;
    }
    if (previous.kind === 'type' && action.kind === 'type') return previous.text === action.text;
    if (previous.kind === 'scroll' && action.kind === 'scroll') {
      return previous.direction === action.direction;
    }
    return true;
  });
}

/** Appends what happened with `decision` (decided on `snapshot`), keeping the latest steps. */
function record(
  ctx: RunContext,
  decision: Decision,
  snapshot: UiSnapshot,
  result: StepRecord['result'],
  detail?: string,
): RunContext {
  const entry: StepRecord = { thought: decision.thought, action: decision.action, result };
  if (decision.screen !== undefined) entry.screen = decision.screen;
  const label = targetLabel(decision.action, snapshot);
  if (label) entry.target = label;
  if (detail !== undefined) entry.detail = detail;
  return { ...ctx, history: [...ctx.history, entry].slice(-MAX_HISTORY) };
}

/**
 * Builds the pure Plan-Execute-Verify reducer: `step(state, event) → { state, effects }`.
 * It never performs I/O; the runtime executes the effects and feeds the results back as events.
 */
export function createStep(config: EngineConfig) {
  const { policy } = config;

  const requestDecision = (ctx: RunContext, snapshot: UiSnapshot): Transition => {
    const subGoal = ctx.plan.subGoals[ctx.subGoalIndex];
    if (!subGoal) return fail(`No sub-goal at index ${ctx.subGoalIndex}`);
    return go(
      { phase: 'deciding', snapshot, ...ctx },
      {
        type: 'RequestDecision',
        goal: ctx.goal,
        subGoal,
        snapshot,
        memory: ctx.memory,
        history: ctx.history,
      },
    );
  };

  /** A new plan was made looking at `snapshot`, so its first decision is taken on that screen. */
  const startPlan = (
    plan: Plan,
    ctx: Omit<RunContext, 'plan' | 'subGoalIndex'>,
    snapshot: UiSnapshot,
  ): Transition => {
    if (plan.subGoals.length === 0) return stay({ phase: 'done', summary: 'Nothing to do' });
    return requestDecision({ ...ctx, plan, subGoalIndex: 0 }, snapshot);
  };

  const requestReplan = (ctx: RunContext, reason: string, snapshot: UiSnapshot): Transition =>
    go(
      { phase: 'replanning', reason, snapshot, ...ctx },
      {
        type: 'RequestPlan',
        goal: ctx.goal,
        snapshot,
        replanReason: reason,
        memory: ctx.memory,
        history: ctx.history,
      },
    );

  /**
   * Plans again. With a fresh `snapshot` (a verification just captured it) it plans right away;
   * without one (the action failed, or the owner took time to reject it) it looks again first.
   */
  const replan = (ctx: RunContext, reason: string, snapshot?: UiSnapshot): Transition => {
    const replans = ctx.replans + 1;
    if (replans > policy.maxReplansPerSubGoal) return fail(`Replan budget exceeded: ${reason}`);
    if (snapshot) return requestReplan({ ...ctx, replans }, reason, snapshot);
    return go({ phase: 'replanning', reason, ...ctx, replans }, { type: 'CaptureSnapshot' });
  };

  /** Runs a device action now, or holds it if the user asked to pause. */
  const act = (ctx: RunContext, snapshot: UiSnapshot, decision: Decision, action: DeviceAction) =>
    ctx.pauseRequested
      ? stay({ phase: 'paused', snapshot, decision, ...ctx })
      : go({ phase: 'acting', snapshot, decision, ...ctx }, { type: 'Act', action });

  const onDecision = (ctx: RunContext, snapshot: UiSnapshot, decision: Decision): Transition => {
    const steps = ctx.steps + 1;
    if (steps > policy.maxSteps) return fail(`Step budget exceeded (${policy.maxSteps})`);
    const next = { ...ctx, steps };
    const { action } = decision;

    switch (action.kind) {
      case 'completeSubGoal': {
        const done = record(next, decision, snapshot, 'ok');
        const subGoalIndex = ctx.subGoalIndex + 1;
        if (subGoalIndex >= ctx.plan.subGoals.length) {
          return stay({ phase: 'done', summary: action.summary });
        }
        return go(
          { phase: 'observing', ...done, subGoalIndex, replans: 0 },
          { type: 'CaptureSnapshot' },
        );
      }
      case 'fail':
        return fail(action.reason);
      case 'answer':
        return stay({ phase: 'done', summary: action.text, reply: action.text });
      case 'say':
        // The narrator speaks it from the history; the agent keeps deciding on this screen.
        return requestDecision(record(next, decision, snapshot, 'ok'), snapshot);
      case 'askUser':
        return go(
          { phase: 'askingUser', snapshot, decision, ...next },
          { type: 'AskUser', question: action.text },
        );
      case 'remember':
        return requestDecision(
          {
            ...record(next, decision, snapshot, 'ok'),
            memory: { ...ctx.memory, [action.key]: action.value },
          },
          snapshot,
        );
      default: {
        // Every remaining kind is a DeviceAction: the compiler narrows `action` here.
        // A "no" is final for that action: never ask the owner the same thing twice.
        const rejected = repeatedRejection(ctx.history, decision, snapshot);
        if (rejected) return fail(`Owner said no: ${rejected.thought}`);
        if (config.isIrreversible(decision, snapshot)) {
          return go(
            { phase: 'awaitingConfirmation', snapshot, decision, ...next },
            { type: 'AskConfirmation', decision },
          );
        }
        return act(next, snapshot, decision, action);
      }
    }
  };

  const onGlobalEvent = (state: AgentState, event: AgentEvent): Transition | undefined => {
    if (isTerminal(state)) return stay(state);
    if (state.phase === 'idle') return undefined;
    switch (event.type) {
      case 'KillSwitch':
        return stay({ phase: 'aborted' });
      case 'Error':
        return fail(event.message);
      case 'PauseRequested':
        return hasRunContext(state) ? stay({ ...state, pauseRequested: true }) : stay(state);
      case 'Resumed': {
        if (state.phase === 'paused') {
          const ctx = { ...contextOf(state), pauseRequested: false };
          return act(ctx, state.snapshot, state.decision, state.decision.action as DeviceAction);
        }
        return hasRunContext(state) ? stay({ ...state, pauseRequested: false }) : stay(state);
      }
      default:
        return undefined;
    }
  };

  return function step(state: AgentState, event: AgentEvent): Transition {
    const global = onGlobalEvent(state, event);
    if (global) return global;

    switch (state.phase) {
      case 'idle':
        return event.type === 'GoalSubmitted'
          ? go({ phase: 'planning', goal: event.goal }, { type: 'CaptureSnapshot' })
          : stay(state);

      case 'planning': {
        if (event.type === 'SnapshotCaptured' && !state.snapshot) {
          const { snapshot } = event;
          return go(
            { phase: 'planning', goal: state.goal, snapshot },
            { type: 'RequestPlan', goal: state.goal, snapshot, memory: {}, history: [] },
          );
        }
        if (event.type === 'PlanReady' && state.snapshot) {
          const fresh = { goal: state.goal, steps: 0, replans: 0, memory: {}, history: [] };
          return startPlan(event.plan, { ...fresh, pauseRequested: false }, state.snapshot);
        }
        return stay(state);
      }

      case 'observing':
        return event.type === 'SnapshotCaptured'
          ? requestDecision(contextOf(state), event.snapshot)
          : stay(state);

      case 'deciding':
        return event.type === 'DecisionMade'
          ? onDecision(contextOf(state), state.snapshot, event.decision)
          : stay(state);

      case 'askingUser': {
        if (event.type !== 'UserAnswered') return stay(state);
        const answer = event.answer?.trim();
        const answered = answer
          ? record(contextOf(state), state.decision, state.snapshot, 'ok', answer)
          : record(contextOf(state), state.decision, state.snapshot, 'unverified', 'no answer');
        return requestDecision(answered, state.snapshot);
      }

      case 'awaitingConfirmation': {
        const ctx = contextOf(state);
        if (event.type === 'Confirmed') {
          return act(ctx, state.snapshot, state.decision, state.decision.action as DeviceAction);
        }
        if (event.type === 'Rejected') {
          const rejected = record(ctx, state.decision, state.snapshot, 'rejected');
          return replan(rejected, `User rejected: ${state.decision.thought}`);
        }
        return stay(state);
      }

      case 'acting': {
        if (event.type !== 'ActionDispatched') return stay(state);
        const ctx = contextOf(state);
        if (!event.ok) {
          const failed = record(ctx, state.decision, state.snapshot, 'failed', event.error);
          return replan(failed, `Action failed: ${event.error}`);
        }
        const verifying: AgentState = {
          phase: 'verifying',
          before: state.snapshot,
          decision: state.decision,
          ...ctx,
        };
        if (event.detail !== undefined) verifying.detail = event.detail;
        return go(verifying, { type: 'CaptureSnapshot' });
      }

      case 'verifying': {
        const ctx = contextOf(state);
        if (event.type === 'SnapshotCaptured' && !state.after) {
          return go(
            { ...state, after: event.snapshot },
            {
              type: 'Verify',
              before: state.before,
              after: event.snapshot,
              // A system action is judged by Android's answer: the screen may not change at all.
              expectation: isSystemAction(state.decision.action) ? {} : state.decision.expectation,
            },
          );
        }
        if (event.type === 'Verified' && state.after) {
          if (event.met)
            return requestDecision(
              record(ctx, state.decision, state.before, 'ok', state.detail),
              state.after,
            );
          const unverified = record(ctx, state.decision, state.before, 'unverified', event.reason);
          return replan(unverified, event.reason, state.after);
        }
        return stay(state);
      }

      case 'replanning': {
        if (event.type === 'SnapshotCaptured' && !state.snapshot) {
          return requestReplan(contextOf(state), state.reason, event.snapshot);
        }
        if (event.type !== 'PlanReady' || !state.snapshot) return stay(state);
        const { goal, steps, replans, memory, pauseRequested, history } = state;
        return startPlan(
          event.plan,
          { goal, steps, replans, memory, pauseRequested, history },
          state.snapshot,
        );
      }

      default:
        return stay(state);
    }
  };
}
