import { buildContext } from '../context/context-builder';
import { createStep } from '../engine/step';
import {
  type AgentEffect,
  type AgentEvent,
  type AgentState,
  DEFAULT_POLICY,
  type Policy,
} from '../engine/types';
import type {
  ActuationPort,
  ClockPort,
  ConfirmationPort,
  DialogPort,
  PerceptionPort,
  PlanRequest,
  ReasonerPort,
} from '../ports/types';
import { type SafetyPolicy, assessDecision, isIrreversible } from '../safety/safety-guard';
import { verify } from '../verify/verifier';

export type RuntimePorts = {
  perception: PerceptionPort;
  actuation: ActuationPort;
  reasoner: ReasonerPort;
  confirmation: ConfirmationPort;
  clock: ClockPort;
  /** Spoken questions (askUser). Without it, questions get no answer. */
  dialog?: DialogPort;
};

export type RuntimeOptions = {
  policy?: Policy;
  safety?: SafetyPolicy;
  /** Time to let the UI settle before each capture (slept on the ClockPort, never JS timers). */
  settleMs?: number;
  /** Called on every state change (overlay, trace, logs). */
  onTransition?: (state: AgentState, event: AgentEvent) => void;
};

const isTerminal = (state: AgentState) =>
  state.phase === 'done' || state.phase === 'failed' || state.phase === 'aborted';

/**
 * Imperative shell around the pure engine: applies events to the reducer, executes the
 * resulting effects against the ports and feeds their outcome back as events.
 *
 * External events (kill, pause, resume) are applied immediately, even while a port call is in
 * flight; a late result arriving after a kill is ignored because terminal states absorb events.
 */
export class AgentRuntime {
  private current: AgentState = { phase: 'idle' };
  private readonly queue: AgentEffect[] = [];
  private wake: (() => void) | undefined;
  private started = false;
  private readonly step: ReturnType<typeof createStep>;

  constructor(
    private readonly ports: RuntimePorts,
    private readonly options: RuntimeOptions = {},
  ) {
    this.step = createStep({
      policy: options.policy ?? DEFAULT_POLICY,
      isIrreversible: (decision, snapshot) => isIrreversible(decision, snapshot, options.safety),
    });
  }

  get state(): AgentState {
    return this.current;
  }

  /** Runs the goal to a terminal state (done, failed or aborted) and returns it. */
  async run(goal: string): Promise<AgentState> {
    if (this.started) throw new Error('AgentRuntime: already started');
    this.started = true;

    this.dispatch({ type: 'GoalSubmitted', goal });
    while (!isTerminal(this.current)) {
      const effect = this.queue.shift();
      if (!effect) {
        // Nothing to do (e.g. paused): wait for an external event.
        await new Promise<void>((resolve) => {
          this.wake = resolve;
        });
        continue;
      }
      this.dispatch(await this.execute(effect));
    }
    return this.current;
  }

  kill(): void {
    this.dispatch({ type: 'KillSwitch' });
  }

  pause(): void {
    this.dispatch({ type: 'PauseRequested' });
  }

  resume(): void {
    this.dispatch({ type: 'Resumed' });
  }

  private dispatch(event: AgentEvent): void {
    const { state, effects } = this.step(this.current, event);
    if (state !== this.current) {
      this.current = state;
      this.options.onTransition?.(state, event);
    }
    this.queue.push(...effects);
    if (isTerminal(state)) this.queue.length = 0;
    const wake = this.wake;
    this.wake = undefined;
    wake?.();
  }

  private async execute(effect: AgentEffect): Promise<AgentEvent> {
    try {
      return await this.perform(effect);
    } catch (error) {
      return { type: 'Error', message: error instanceof Error ? error.message : String(error) };
    }
  }

  private async perform(effect: AgentEffect): Promise<AgentEvent> {
    const { perception, actuation, reasoner, confirmation, clock } = this.ports;
    switch (effect.type) {
      case 'RequestPlan': {
        const request: PlanRequest = {
          goal: effect.goal,
          context: buildContext(effect.snapshot),
          memory: effect.memory,
          history: effect.history,
        };
        if (effect.replanReason !== undefined) request.replanReason = effect.replanReason;
        return { type: 'PlanReady', plan: await reasoner.plan(request) };
      }

      case 'CaptureSnapshot': {
        if (this.options.settleMs) await clock.sleep(this.options.settleMs);
        return { type: 'SnapshotCaptured', snapshot: await perception.snapshot() };
      }

      case 'RequestDecision': {
        const decision = await reasoner.decide({
          goal: effect.goal,
          subGoal: effect.subGoal,
          context: buildContext(effect.snapshot),
          memory: effect.memory,
          history: effect.history,
        });
        return { type: 'DecisionMade', decision };
      }

      case 'AskUser': {
        // No dialog or no microphone: the agent decides without an answer.
        const answer = await (this.ports.dialog?.ask(effect.question) ?? Promise.resolve(null))
          .then((heard) => heard ?? null)
          .catch(() => null);
        return { type: 'UserAnswered', answer };
      }

      case 'AskConfirmation': {
        const snapshot = 'snapshot' in this.current ? this.current.snapshot : undefined;
        const reasons = snapshot
          ? assessDecision(effect.decision, snapshot, this.options.safety).reasons
          : [];
        const confirmed = await confirmation.confirm(effect.decision, reasons, snapshot);
        return { type: confirmed ? 'Confirmed' : 'Rejected' };
      }

      case 'Act': {
        if (effect.action.kind === 'wait') {
          await clock.sleep(effect.action.ms);
          return { type: 'ActionDispatched', ok: true };
        }
        const result = await actuation.perform(effect.action);
        if (!result.ok) return { type: 'ActionDispatched', ok: false, error: result.error };
        return result.detail === undefined
          ? { type: 'ActionDispatched', ok: true }
          : { type: 'ActionDispatched', ok: true, detail: result.detail };
      }

      case 'Verify': {
        const result = verify(effect.before, effect.after, effect.expectation);
        return result.met
          ? { type: 'Verified', met: true }
          : { type: 'Verified', met: false, reason: `${result.reason}: ${result.detail}` };
      }
    }
  }
}
