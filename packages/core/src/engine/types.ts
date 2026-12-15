import type { UiSnapshot } from '@baqueano/protocol';

import type {
  Decision,
  DeviceAction,
  Expectation,
  Plan,
  SubGoal,
  WorkingMemory,
} from '../domain/types';

/** Data carried by every non-terminal phase. */
export type RunContext = {
  goal: string;
  plan: Plan;
  subGoalIndex: number;
  /** Decisions taken so far (budgeted by `maxSteps`). */
  steps: number;
  /** Replans for the current sub-goal (budgeted by `maxReplansPerSubGoal`). */
  replans: number;
  memory: WorkingMemory;
  /** User asked to pause: the next device action is held until `Resumed`. */
  pauseRequested: boolean;
};

export type AgentState =
  | { phase: 'idle' }
  | { phase: 'planning'; goal: string }
  | ({ phase: 'observing' } & RunContext)
  | ({ phase: 'deciding'; snapshot: UiSnapshot } & RunContext)
  | ({ phase: 'awaitingConfirmation'; snapshot: UiSnapshot; decision: Decision } & RunContext)
  | ({ phase: 'paused'; snapshot: UiSnapshot; decision: Decision } & RunContext)
  | ({ phase: 'acting'; snapshot: UiSnapshot; decision: Decision } & RunContext)
  | ({
      phase: 'verifying';
      before: UiSnapshot;
      decision: Decision;
      after?: UiSnapshot;
    } & RunContext)
  | ({ phase: 'replanning'; reason: string } & RunContext)
  | { phase: 'done'; summary: string }
  | { phase: 'failed'; reason: string }
  | { phase: 'aborted' };

export type Phase = AgentState['phase'];

export type AgentEvent =
  | { type: 'GoalSubmitted'; goal: string }
  | { type: 'PlanReady'; plan: Plan }
  | { type: 'SnapshotCaptured'; snapshot: UiSnapshot }
  | { type: 'DecisionMade'; decision: Decision }
  | { type: 'Confirmed' }
  | { type: 'Rejected' }
  | { type: 'ActionDispatched'; ok: true }
  | { type: 'ActionDispatched'; ok: false; error: string }
  | { type: 'Verified'; met: true }
  | { type: 'Verified'; met: false; reason: string }
  | { type: 'PauseRequested' }
  | { type: 'Resumed' }
  | { type: 'KillSwitch' }
  | { type: 'Error'; message: string };

/** Side effects the runtime must perform; each one eventually feeds an event back. */
export type AgentEffect =
  | { type: 'RequestPlan'; goal: string; replanReason?: string; memory?: WorkingMemory }
  | { type: 'CaptureSnapshot' }
  | {
      type: 'RequestDecision';
      goal: string;
      subGoal: SubGoal;
      snapshot: UiSnapshot;
      memory: WorkingMemory;
    }
  | { type: 'AskConfirmation'; decision: Decision }
  | { type: 'Act'; action: DeviceAction }
  | { type: 'Verify'; before: UiSnapshot; after: UiSnapshot; expectation: Expectation };

export type Transition = { state: AgentState; effects: AgentEffect[] };

export type Policy = {
  maxSteps: number;
  maxReplansPerSubGoal: number;
};

export type EngineConfig = {
  policy: Policy;
  /** Final say on whether a decision needs human confirmation (wired to the SafetyGuard). */
  isIrreversible: (decision: Decision, snapshot: UiSnapshot) => boolean;
};

export const DEFAULT_POLICY: Policy = { maxSteps: 40, maxReplansPerSubGoal: 3 };
