import {
  AgentRuntime,
  type AgentState,
  type Decision,
  type DecisionRequest,
  type Plan,
  type ReasonerPort,
} from '@baqueano/core';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { engageHardStop, releaseHardStop } from '../../modules/agent-os';
import { nativeActuation, nativeClock, nativePerception } from '../agent/native-ports';
import { bindOverlayStop, overlayTransitions } from '../agent/overlay-bridge';

const SETTINGS = 'com.android.settings';

const PLAN: Plan = {
  subGoals: [
    { description: 'Abrir Ajustes > Display', doneWhen: 'Se ve "Brightness level"' },
    { description: 'Volver a la pantalla anterior', doneWhen: 'Ya no se ve "Brightness level"' },
  ],
};

const decision = (over: Pick<Decision, 'action'> & Partial<Decision>): Decision => ({
  thought: '',
  expectation: {},
  irreversible: false,
  ...over,
});

/** Index of the first interactive line in the rendered context that contains `label`. */
function indexOf(context: string, label: string): number | undefined {
  const line = context.split('\n').find((l) => /^\[\d+\]/.test(l) && l.includes(label));
  const match = line?.match(/^\[(\d+)\]/);
  return match ? Number(match[1]) : undefined;
}

/**
 * Scripted brain for the dev demo. It reads the real rendered context like the LLM will,
 * and adapts if Settings is already open on Display. It never toggles any setting.
 */
function scriptedReasoner(log: (line: string) => void): ReasonerPort {
  let opened = false;
  return {
    plan: async () => PLAN,
    decide: async ({ subGoal, context }: DecisionRequest) => {
      const onDisplay = context.includes('Brightness level');
      if (subGoal === PLAN.subGoals[0]) {
        if (onDisplay)
          return decision({
            thought: 'Ya estoy en Display',
            action: { kind: 'completeSubGoal', summary: 'En Display' },
          });
        if (!context.startsWith(`app: ${SETTINGS}`) || !opened) {
          opened = true;
          return decision({
            thought: 'Abro Ajustes',
            action: { kind: 'launchApp', packageName: SETTINGS },
            expectation: { inApp: SETTINGS, screenChanges: true },
          });
        }
        const index = indexOf(context, 'Display');
        if (!index) return decision({ action: { kind: 'fail', reason: 'No encuentro "Display"' } });
        log(`toco [${index}] Display`);
        return decision({
          thought: 'Entro a Display',
          action: { kind: 'tap', target: { index } },
          expectation: { screenChanges: true, textAppears: 'Brightness level' },
        });
      }
      if (onDisplay) {
        return decision({
          thought: 'Vuelvo atrás',
          action: { kind: 'back' },
          expectation: { screenChanges: true },
        });
      }
      return decision({ action: { kind: 'completeSubGoal', summary: 'Navegación F0 completa' } });
    },
  };
}

/** Dev-only: runs the real AgentRuntime on the real phone with a scripted brain (no LLM). */
export function F0NavigationTool() {
  const [lines, setLines] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const runtime = useRef<AgentRuntime | null>(null);

  const log = (line: string) => {
    console.log(`[f0] ${line}`);
    setLines((previous) => [...previous.slice(-12), line]);
  };

  const start = async () => {
    setLines([]);
    setRunning(true);
    releaseHardStop();
    const mirror = overlayTransitions();
    const agent = new AgentRuntime(
      {
        perception: nativePerception,
        actuation: nativeActuation,
        reasoner: scriptedReasoner(log),
        confirmation: { confirm: async () => false },
        clock: nativeClock,
      },
      {
        // Slow enough to watch the overlay (and to reach STOP) during the demo.
        settleMs: 1500,
        onTransition: (state: AgentState) => {
          mirror(state);
          const detail =
            'reason' in state
              ? `: ${state.reason}`
              : 'summary' in state
                ? `: ${state.summary}`
                : '';
          log(`${state.phase}${detail}`);
        },
      },
    );
    runtime.current = agent;
    const unbindStop = bindOverlayStop(agent);
    await agent.run('Navegá a Ajustes > Display y volvé');
    unbindStop();
    setRunning(false);
  };

  const stop = () => {
    engageHardStop();
    runtime.current?.kill();
  };

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          disabled={running}
          onPress={start}
          style={styles.button}
        >
          <Text style={styles.text}>Probar navegación F0</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={stop} style={[styles.button, styles.stop]}>
          <Text style={styles.stopText}>STOP</Text>
        </Pressable>
      </View>
      {lines.map((line, i) => (
        <Text key={i} style={styles.mono}>
          {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', gap: 4 },
  row: { flexDirection: 'row', gap: 8 },
  button: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#3A3F48',
    borderRadius: 4,
    padding: 12,
    alignItems: 'center',
  },
  stop: { flex: 0, minWidth: 88, borderColor: '#FF5C5C', backgroundColor: '#FF5C5C' },
  text: { color: '#E8EAED', fontSize: 14 },
  stopText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  mono: { color: '#9AA0A8', fontSize: 11, fontFamily: 'monospace' },
});
