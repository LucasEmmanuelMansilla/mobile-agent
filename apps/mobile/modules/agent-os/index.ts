import { NativeModule, requireNativeModule } from 'expo';

declare class AgentOsNativeModule extends NativeModule {
  /** The user enabled Baqueano's accessibility service in system settings. */
  isAccessibilityServiceEnabled(): boolean;
  /** The system has the service bound and running in this process. */
  isAccessibilityServiceConnected(): boolean;
  /** Opens the system accessibility settings screen. */
  openAccessibilitySettings(): void;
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
