import type { UiSnapshot } from '@baqueano/protocol';

import type {
  Decision,
  DeviceAction,
  Expectation,
  Plan,
  StepRecord,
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
  /** Most recent steps, oldest first (bounded by `MAX_HISTORY`). */
  history: readonly StepRecord[];
};

export const MAX_HISTORY = 8;

export type AgentState =
  | { phase: 'idle' }
  /** Captures the screen first (no snapshot yet), then asks for a plan that starts from it. */
  | { phase: 'planning'; goal: string; snapshot?: UiSnapshot }
  | ({ phase: 'observing' } & RunContext)
  | ({ phase: 'deciding'; snapshot: UiSnapshot } & RunContext)
  | ({ phase: 'awaitingConfirmation'; snapshot: UiSnapshot; decision: Decision } & RunContext)
  | ({ phase: 'paused'; snapshot: UiSnapshot; decision: Decision } & RunContext)
  /** Waiting for the owner's answer to an askUser question. */
  | ({ phase: 'askingUser'; snapshot: UiSnapshot; decision: Decision } & RunContext)
  | ({ phase: 'acting'; snapshot: UiSnapshot; decision: Decision } & RunContext)
  | ({
      phase: 'verifying';
      before: UiSnapshot;
      decision: Decision;
      after?: UiSnapshot;
      /** What Android answered to a system action, kept for the history. */
      detail?: string;
    } & RunContext)
  /** Plans again from `snapshot`; without one it captures the screen first. */
  | ({ phase: 'replanning'; reason: string; snapshot?: UiSnapshot } & RunContext)
  /** `reply` is set when the task was a question: it is what the owner should hear. */
  | { phase: 'done'; summary: string; reply?: string }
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
  | { type: 'ActionDispatched'; ok: true; detail?: string }
  | { type: 'ActionDispatched'; ok: false; error: string }
  | { type: 'Verified'; met: true }
  | { type: 'Verified'; met: false; reason: string }
  | { type: 'PauseRequested' }
  | { type: 'Resumed' }
  | { type: 'KillSwitch' }
  /** The owner's answer to an askUser question; null on silence or no microphone. */
  | { type: 'UserAnswered'; answer: string | null }
  | { type: 'Error'; message: string };

/** Side effects the runtime must perform; each one eventually feeds an event back. */
export type AgentEffect =
  | {
      type: 'RequestPlan';
      goal: string;
      /** The screen the plan must start from. */
      snapshot: UiSnapshot;
      replanReason?: string;
      memory: WorkingMemory;
      history: readonly StepRecord[];
    }
  | { type: 'CaptureSnapshot' }
  | {
      type: 'RequestDecision';
      goal: string;
      subGoal: SubGoal;
      snapshot: UiSnapshot;
      memory: WorkingMemory;
      history: readonly StepRecord[];
    }
  | { type: 'AskConfirmation'; decision: Decision }
  | { type: 'Act'; action: DeviceAction }
  | { type: 'AskUser'; question: string }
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
