import type { UiSnapshot } from '@baqueano/protocol';

import type { Decision, DeviceAction, Plan } from '../domain/types';
import type {
  AgentEffect,
  AgentEvent,
  AgentState,
  EngineConfig,
  RunContext,
  Transition,
} from './types';

type ActiveState = Extract<AgentState, RunContext>;

const isTerminal = (state: AgentState) =>
  state.phase === 'done' || state.phase === 'failed' || state.phase === 'aborted';

const hasRunContext = (state: AgentState): state is ActiveState => 'plan' in state;

const stay = (state: AgentState): Transition => ({ state, effects: [] });
const go = (state: AgentState, ...effects: AgentEffect[]): Transition => ({ state, effects });
const fail = (reason: string): Transition => stay({ phase: 'failed', reason });

function contextOf(state: RunContext): RunContext {
  const { goal, plan, subGoalIndex, steps, replans, memory, pauseRequested } = state;
  return { goal, plan, subGoalIndex, steps, replans, memory, pauseRequested };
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
      { type: 'RequestDecision', goal: ctx.goal, subGoal, snapshot, memory: ctx.memory },
    );
  };

  const startPlan = (plan: Plan, ctx: Omit<RunContext, 'plan' | 'subGoalIndex'>): Transition => {
    if (plan.subGoals.length === 0) return stay({ phase: 'done', summary: 'Nothing to do' });
    return go({ phase: 'observing', ...ctx, plan, subGoalIndex: 0 }, { type: 'CaptureSnapshot' });
  };

  const replan = (ctx: RunContext, reason: string): Transition => {
    const replans = ctx.replans + 1;
    if (replans > policy.maxReplansPerSubGoal) return fail(`Replan budget exceeded: ${reason}`);
    return go(
      { phase: 'replanning', reason, ...ctx, replans },
      { type: 'RequestPlan', goal: ctx.goal, replanReason: reason, memory: ctx.memory },
    );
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
        const subGoalIndex = ctx.subGoalIndex + 1;
        if (subGoalIndex >= ctx.plan.subGoals.length) {
          return stay({ phase: 'done', summary: action.summary });
        }
        return go(
          { phase: 'observing', ...next, subGoalIndex, replans: 0 },
          { type: 'CaptureSnapshot' },
        );
      }
      case 'fail':
        return fail(action.reason);
      case 'remember':
        return requestDecision(
          { ...next, memory: { ...ctx.memory, [action.key]: action.value } },
          snapshot,
        );
      default: {
        // Every remaining kind is a DeviceAction: the compiler narrows `action` here.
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
          ? go({ phase: 'planning', goal: event.goal }, { type: 'RequestPlan', goal: event.goal })
          : stay(state);

      case 'planning':
        return event.type === 'PlanReady'
          ? startPlan(event.plan, {
              goal: state.goal,
              steps: 0,
              replans: 0,
              memory: {},
              pauseRequested: false,
            })
          : stay(state);

      case 'observing':
        return event.type === 'SnapshotCaptured'
          ? requestDecision(contextOf(state), event.snapshot)
          : stay(state);

      case 'deciding':
        return event.type === 'DecisionMade'
          ? onDecision(contextOf(state), state.snapshot, event.decision)
          : stay(state);

      case 'awaitingConfirmation': {
        const ctx = contextOf(state);
        if (event.type === 'Confirmed') {
          return act(ctx, state.snapshot, state.decision, state.decision.action as DeviceAction);
        }
        if (event.type === 'Rejected')
          return replan(ctx, `User rejected: ${state.decision.thought}`);
        return stay(state);
      }

      case 'acting': {
        if (event.type !== 'ActionDispatched') return stay(state);
        const ctx = contextOf(state);
        if (!event.ok) return replan(ctx, `Action failed: ${event.error}`);
        return go(
          { phase: 'verifying', before: state.snapshot, decision: state.decision, ...ctx },
          { type: 'CaptureSnapshot' },
        );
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
              expectation: state.decision.expectation,
            },
          );
        }
        if (event.type === 'Verified' && state.after) {
          return event.met ? requestDecision(ctx, state.after) : replan(ctx, event.reason);
        }
        return stay(state);
      }

      case 'replanning': {
        if (event.type !== 'PlanReady') return stay(state);
        const { goal, steps, replans, memory, pauseRequested } = state;
        return startPlan(event.plan, { goal, steps, replans, memory, pauseRequested });
      }

      default:
        return stay(state);
    }
  };
}
