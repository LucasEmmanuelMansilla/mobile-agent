import type { ActuationPort, ClockPort, PerceptionPort } from '@baqueano/core';

import { captureSnapshot, nativeSleep, performAction } from '../../modules/agent-os';

/** PerceptionPort backed by the accessibility service (agent-os native module). */
export const nativePerception: PerceptionPort = {
  snapshot: captureSnapshot,
};

/** ActuationPort backed by the accessibility service; the native ActionGuard has the last word. */
export const nativeActuation: ActuationPort = {
  perform: performAction,
};

/** ClockPort backed by native timers, which keep running while the app is in background. */
export const nativeClock: ClockPort = {
  now: () => Date.now(),
  sleep: nativeSleep,
};
