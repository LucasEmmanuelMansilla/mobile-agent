import { type UiSnapshot, parseUiSnapshot } from '@baqueano/protocol';
import { NativeModule, requireNativeModule } from 'expo';

declare class AgentOsNativeModule extends NativeModule {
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
}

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
