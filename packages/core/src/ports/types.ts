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

/** `detail`: what Android answered to a system action (e.g. the volume it set). */
export type ActionResult = { ok: true; detail?: string } | { ok: false; error: string };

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
 * The agent's voice. The agent itself never waits for it; questions do (the microphone opens
 * only after the question has been heard). Adapters: NeuralVoice (proxy + audio player) with
 * the native TextToSpeech as fallback; tests use fakes.
 */
export interface SpeechPort {
  /** Resolves once it has finished sounding, was cut, or could not be said. Never rejects. */
  speak(utterance: Utterance): Promise<void>;
  stop(): void;
}

/** An audio file from the neural voice, base64 encoded. */
export type SpeechAudio = { audio: string; mediaType: string };

/** Plays an audio file on the accessibility stream. Adapter: native MediaPlayer. */
export interface AudioPlayerPort {
  /** Resolves when playback ends or is stopped. */
  play(audio: SpeechAudio): Promise<void>;
  stop(): void;
}

/**
 * Listens once for the owner's voice (es-AR). Adapter: native SpeechRecognizer.
 * Resolves with what was heard, null on silence or cancel; rejects if voice input is unavailable.
 */
export interface ListenPort {
  listen(): Promise<string | null>;
  cancel(): void;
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
 * Adapter: SpokenDialog (SpeechPort + ListenPort).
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
