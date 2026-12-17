import type { LanguageTier, ProxyMessage, UiSnapshot } from '@baqueano/protocol';

import type {
  Decision,
  DeviceAction,
  Plan,
  StepRecord,
  SubGoal,
  WorkingMemory,
} from '../domain/types';

/** Reads the current screen. Adapter: native `agent-os` module; fake: SimulatedDevice. */
export interface PerceptionPort {
  snapshot(): Promise<UiSnapshot>;
}

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Performs device actions. Adapter: native `agent-os` module; fake: SimulatedDevice. */
export interface ActuationPort {
  perform(action: DeviceAction): Promise<ActionResult>;
}

export type PlanRequest = {
  goal: string;
  /** The current screen rendered by the context builder: the plan starts from here. */
  context: string;
  replanReason?: string;
  memory: WorkingMemory;
  history: readonly StepRecord[];
};

export type DecisionRequest = {
  goal: string;
  subGoal: SubGoal;
  /** The snapshot rendered by the context builder. */
  context: string;
  memory: WorkingMemory;
  /** Most recent steps, oldest first. */
  history: readonly StepRecord[];
};

/**
 * The agent's reasoning: planning and per-step decisions. The real adapter builds prompts and
 * calls the LLM through the proxy; tests use a ScriptedReasoner.
 */
export interface ReasonerPort {
  plan(request: PlanRequest): Promise<Plan>;
  decide(request: DecisionRequest): Promise<Decision>;
}

export type LlmRequest = {
  tier: LanguageTier;
  system: string;
  messages: ProxyMessage[];
  /** JSON Schema of the structured output (an object). */
  schema: Record<string, unknown> & { type: 'object' };
};

/**
 * Structured generation by a language model. Returns the raw output, which the reasoner
 * validates. Adapter: ProxyClient (HTTP to the Baqueano proxy); tests use fakes.
 */
export interface LlmPort {
  generate(request: LlmRequest): Promise<unknown>;
}

/** Something said out loud to the owner. */
export type Utterance = {
  text: string;
  /** high: results, errors and questions; normal: running commentary. */
  priority: 'high' | 'normal';
  /** Cut whatever is being said first (e.g. after STOP). */
  interrupt: boolean;
};

/**
 * The agent's voice. Fire-and-forget: the agent never waits for speech to finish.
 * Adapter: native TextToSpeech (es-AR); tests use fakes.
 */
export interface SpeechPort {
  speak(utterance: Utterance): void;
  stop(): void;
}

/** Asks the human before irreversible actions. Adapter: overlay confirmation sheet. */
export interface ConfirmationPort {
  /** `snapshot` is the screen the decision was taken on (to name the app in the question). */
  confirm(decision: Decision, reasons: string[], snapshot?: UiSnapshot): Promise<boolean>;
}

/**
 * Spoken question and answer. `ask` says the question, waits until it has been said, listens
 * and resolves with what was heard (null on silence or no match). Rejects when the microphone
 * is unavailable. `cancel` stops talking and listening; a pending `ask` resolves null.
 * Adapter: native TextToSpeech + SpeechRecognizer (es-AR).
 */
export interface DialogPort {
  ask(question: string): Promise<string | null>;
  cancel(): void;
}

/**
 * Big on-screen Yes/No sheet for confirmations. `show` resolves when a button is pressed.
 * Adapter: overlay sheet in the agent-os module.
 */
export interface ConfirmSheetPort {
  show(request: { question: string; app: string; detail?: string }): Promise<boolean>;
  hide(): void;
}

/**
 * Time source. The real adapter is native (JS timers freeze in background, see spike 02);
 * tests use a ManualClock.
 */
export interface ClockPort {
  now(): number;
  sleep(ms: number): Promise<void>;
}
