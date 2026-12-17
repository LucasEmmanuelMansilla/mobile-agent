import type { ActionResult, DeviceAction, OverlayView } from '@baqueano/core';
import { type UiSnapshot, parseUiSnapshot } from '@baqueano/protocol';
import { NativeModule, requireNativeModule } from 'expo';

type AgentOsEvents = {
  onStopPressed: () => void;
  onConfirmationAnswer: (event: { answer: boolean }) => void;
  onInvoked: () => void;
};

declare class AgentOsNativeModule extends NativeModule<AgentOsEvents> {
  /** The user enabled Baqueano's accessibility service in system settings. */
  isAccessibilityServiceEnabled(): boolean;
  /** The system has the service bound and running in this process. */
  isAccessibilityServiceConnected(): boolean;
  /** Opens the system accessibility settings screen. */
  openAccessibilitySettings(): void;
  /** UiSnapshot JSON of the current screen. Rejects with E_SERVICE_DISCONNECTED, E_NO_WINDOW or E_CAPTURE. */
  captureSnapshot(): Promise<string>;
  /** Resolves after `ms` from a native Handler (JS timers freeze in background). */
  sleep(ms: number): Promise<void>;
  /** Performs a device action on the last captured screen. Never rejects. */
  performAction(action: NativeAction): Promise<{ ok: true } | { ok: false; error: string }>;
  /** Kill switch: the native layer refuses every action until released. */
  engageHardStop(): void;
  releaseHardStop(): void;
  overlayShow(): void;
  overlayHide(): void;
  overlayUpdate(view: OverlayView): void;
  /** Says `text` in Rioplatense Spanish; `interrupt` cuts whatever is being said first. */
  speak(text: string, interrupt: boolean): void;
  stopSpeaking(): void;
  /** Says the question, then listens once (es-AR). Null on silence; rejects if voice is unavailable. */
  ask(question: string): Promise<string | null>;
  cancelAsk(): void;
  /** Big Yes/No sheet; the answer arrives as onConfirmationAnswer. */
  confirmShow(question: string, app: string, detail: string | null): void;
  confirmHide(): void;
}

/** Device actions the native layer executes; `wait` is handled by the JS clock. */
type NativeAction = Exclude<DeviceAction, { kind: 'wait' }>;

const AgentOs = requireNativeModule<AgentOsNativeModule>('AgentOs');

export type AccessibilityStatus = 'disabled' | 'enabled-not-connected' | 'connected';

export function getAccessibilityStatus(): AccessibilityStatus {
  if (!AgentOs.isAccessibilityServiceEnabled()) return 'disabled';
  return AgentOs.isAccessibilityServiceConnected() ? 'connected' : 'enabled-not-connected';
}

export function openAccessibilitySettings(): void {
  AgentOs.openAccessibilitySettings();
}

/**
 * Captures the current screen. The native JSON is re-validated against the protocol here
 * (anti-corruption layer): anything off-contract fails loudly instead of reaching the agent.
 */
export async function captureSnapshot(): Promise<UiSnapshot> {
  const json = await AgentOs.captureSnapshot();
  const parsed = parseUiSnapshot(JSON.parse(json));
  if (!parsed.ok) throw new Error(`Native snapshot violates the protocol: ${parsed.error}`);
  return parsed.value;
}

export function nativeSleep(ms: number): Promise<void> {
  return AgentOs.sleep(ms);
}

/** Runs a device action natively; `wait` sleeps on the native clock instead. */
export async function performAction(action: DeviceAction): Promise<ActionResult> {
  if (action.kind === 'wait') {
    await AgentOs.sleep(action.ms);
    return { ok: true };
  }
  return AgentOs.performAction(action);
}

export function engageHardStop(): void {
  AgentOs.engageHardStop();
}

export function releaseHardStop(): void {
  AgentOs.releaseHardStop();
}

export const overlay = {
  show: () => AgentOs.overlayShow(),
  hide: () => AgentOs.overlayHide(),
  update: (view: OverlayView) => AgentOs.overlayUpdate(view),
  /** The user pressed STOP in the overlay (the native hard stop is already engaged). */
  onStop: (listener: () => void) => AgentOs.addListener('onStopPressed', listener),
};

export const voice = {
  speak: (text: string, interrupt: boolean) => AgentOs.speak(text, interrupt),
  stop: () => AgentOs.stopSpeaking(),
};

export const dialog = {
  ask: (question: string) => AgentOs.ask(question),
  cancel: () => AgentOs.cancelAsk(),
};

let pendingAnswer: { remove: () => void } | undefined;

export const confirmSheet = {
  /** Shows the sheet; resolves with the pressed button. */
  show: (request: { question: string; app: string; detail?: string }): Promise<boolean> =>
    new Promise((resolve) => {
      pendingAnswer?.remove();
      const subscription = AgentOs.addListener('onConfirmationAnswer', ({ answer }) => {
        subscription.remove();
        pendingAnswer = undefined;
        resolve(answer);
      });
      pendingAnswer = subscription;
      AgentOs.confirmShow(request.question, request.app, request.detail ?? null);
    }),
  hide: () => {
    pendingAnswer?.remove();
    pendingAnswer = undefined;
    AgentOs.confirmHide();
  },
};

/** The owner pressed the system accessibility button (or their shortcut) to invoke Baqueano. */
export function onInvoked(listener: () => void) {
  return AgentOs.addListener('onInvoked', listener);
}
