import type { UiSnapshot } from '@baqueano/protocol';

import type { Decision, DeviceAction, Plan, SubGoal, WorkingMemory } from '../domain/types';

/** Reads the current screen. Adapter: native `agent-os` module; fake: SimulatedDevice. */
export interface PerceptionPort {
  snapshot(): Promise<UiSnapshot>;
}

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Performs device actions. Adapter: native `agent-os` module; fake: SimulatedDevice. */
export interface ActuationPort {
  perform(action: DeviceAction): Promise<ActionResult>;
}

export type PlanRequest = { goal: string; replanReason?: string; memory?: WorkingMemory };

export type DecisionRequest = {
  goal: string;
  subGoal: SubGoal;
  /** The snapshot rendered by the context builder. */
  context: string;
  memory: WorkingMemory;
};

/**
 * The agent's reasoning: planning and per-step decisions. The real adapter builds prompts and
 * calls the LLM through the proxy; tests use a ScriptedReasoner.
 */
export interface ReasonerPort {
  plan(request: PlanRequest): Promise<Plan>;
  decide(request: DecisionRequest): Promise<Decision>;
}

/** Asks the human before irreversible actions. Adapter: overlay confirmation sheet. */
export interface ConfirmationPort {
  confirm(decision: Decision, reasons: string[]): Promise<boolean>;
}

/**
 * Time source. The real adapter is native (JS timers freeze in background, see spike 02);
 * tests use a ManualClock.
 */
export interface ClockPort {
  now(): number;
  sleep(ms: number): Promise<void>;
}
