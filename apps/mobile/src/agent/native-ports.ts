import type { ClockPort, PerceptionPort } from '@baqueano/core';

import { captureSnapshot, nativeSleep } from '../../modules/agent-os';

/** PerceptionPort backed by the accessibility service (agent-os native module). */
export const nativePerception: PerceptionPort = {
  snapshot: captureSnapshot,
};

/** ClockPort backed by native timers, which keep running while the app is in background. */
export const nativeClock: ClockPort = {
  now: () => Date.now(),
  sleep: nativeSleep,
};
