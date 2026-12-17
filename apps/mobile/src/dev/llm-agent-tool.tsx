import { AgentRuntime, type AgentState, narrate, ProxyError } from '@baqueano/core';
import type { QuotaResponse } from '@baqueano/protocol';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { engageHardStop, releaseHardStop } from '../../modules/agent-os';
import { nativeActuation, nativeClock, nativePerception } from '../agent/native-ports';
import {
  nativeConfirmSheet,
  nativeDialog,
  requestMicrophone,
  voiceConfirmation,
} from '../agent/native-confirmation';
import { nativeSpeech } from '../agent/native-speech';
import { bindOverlayStop, overlayTransitions } from '../agent/overlay-bridge';
import { deviceToken, llmReasoner, proxyClient, signIn } from '../agent/proxy';

/** STOP also closes a pending question: stop listening and remove the sheet. */
function nativeConfirmCancel() {
  nativeDialog.cancel();
  nativeConfirmSheet.hide();
}

/** A goal that only navigates: it never changes a setting. */
const DEFAULT_GOAL = 'Entrá a la sección Display de Ajustes';

function describe(state: AgentState): string | undefined {
  switch (state.phase) {
    case 'planning':
      return 'planificando…';
    case 'acting':
      return `${state.decision.thought} → ${state.decision.action.kind}`;
    case 'replanning':
      return `replanifico: ${state.reason}`;
    case 'done':
      return `listo: ${state.summary}`;
    case 'failed':
      return `falló: ${state.reason}`;
    case 'aborted':
      return 'detenido';
    default:
      return undefined;
  }
}

function errorText(error: unknown): string {
  if (error instanceof ProxyError) return error.code;
  return error instanceof Error ? error.message : String(error);
}

/**
 * Dev-only: runs the real AgentRuntime with the LLM reasoner through the Baqueano proxy.
 * Irreversible decisions are always rejected until the confirmation sheet exists.
 */
export function LlmAgentTool() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [code, setCode] = useState('');
  const [goal, setGoal] = useState(DEFAULT_GOAL);
  const [quota, setQuota] = useState<QuotaResponse | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const runtime = useRef<AgentRuntime | null>(null);

  const log = useCallback((line: string) => {
    console.log(`[llm] ${line}`);
    setLines((previous) => [...previous.slice(-12), line]);
  }, []);

  const refreshQuota = useCallback(async () => {
    try {
      setQuota(await proxyClient.quota());
    } catch (error) {
      log(`cuota: ${errorText(error)}`);
    }
  }, [log]);

  useEffect(() => {
    void deviceToken.get().then((token) => {
      setSignedIn(token !== null);
      if (token !== null) void refreshQuota();
    });
  }, [refreshQuota]);

  const redeem = async () => {
    try {
      await signIn(code);
      setCode('');
      setSignedIn(true);
      log('invitación canjeada');
      await refreshQuota();
    } catch (error) {
      log(`canje: ${errorText(error)}`);
    }
  };

  const signOut = async () => {
    await deviceToken.clear();
    setSignedIn(false);
    setQuota(null);
  };

  const start = async () => {
    setLines([]);
    // While the app is in front: asked mid-run, the dialog would hide under the sheet.
    if (!(await requestMicrophone())) log('sin micrófono: las confirmaciones van con los botones');
    setRunning(true);
    releaseHardStop();
    const mirror = overlayTransitions();
    const speak = narrate(nativeSpeech, 'normal');
    const agent = new AgentRuntime(
      {
        perception: nativePerception,
        actuation: nativeActuation,
        reasoner: llmReasoner,
        confirmation: {
          confirm: async (decision, reasons, snapshot) => {
            const yes = await voiceConfirmation.confirm(decision, reasons, snapshot);
            log(`${yes ? 'confirmado' : 'rechazado'}: ${decision.thought}`);
            return yes;
          },
        },
        clock: nativeClock,
      },
      {
        settleMs: 1200,
        onTransition: (state: AgentState) => {
          mirror(state);
          speak(state);
          const line = describe(state);
          if (line) log(line);
        },
      },
    );
    runtime.current = agent;
    const unbindStop = bindOverlayStop(agent);
    await agent.run(goal.trim());
    unbindStop();
    setRunning(false);
    await refreshQuota();
  };

  const stop = () => {
    engageHardStop();
    nativeSpeech.stop();
    nativeConfirmCancel();
    runtime.current?.kill();
  };

  if (signedIn === null) return null;

  return (
    <View style={styles.box}>
      <Text style={styles.title}>AGENTE · LLM</Text>
      {!signedIn ? (
        <View style={styles.row}>
          <TextInput
            accessibilityLabel="Código de invitación"
            autoCapitalize="characters"
            autoCorrect={false}
            onChangeText={setCode}
            placeholder="BAQ-XXXX-XXXX-XXXX"
            placeholderTextColor="#5F6670"
            style={[styles.input, styles.grow]}
            value={code}
          />
          <Pressable accessibilityRole="button" onPress={redeem} style={styles.button}>
            <Text style={styles.text}>Canjear</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.row}>
            <Text style={[styles.mono, styles.grow]}>
              {quota
                ? `cuota: ${quota.usedTokens.toLocaleString('es-AR')} / ${quota.limitTokens.toLocaleString('es-AR')} tokens`
                : 'cuota: …'}
            </Text>
            <Pressable accessibilityRole="button" onPress={signOut}>
              <Text style={styles.link}>Salir</Text>
            </Pressable>
          </View>
          <TextInput
            accessibilityLabel="Objetivo"
            multiline
            onChangeText={setGoal}
            style={styles.input}
            value={goal}
          />
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              disabled={running || goal.trim() === ''}
              onPress={start}
              style={[styles.button, styles.grow]}
            >
              <Text style={styles.text}>{running ? 'Ejecutando…' : 'Ejecutar con LLM'}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={stop}
              style={[styles.button, styles.stop]}
            >
              <Text style={styles.stopText}>STOP</Text>
            </Pressable>
          </View>
        </>
      )}
      {lines.map((line, i) => (
        <Text key={i} style={styles.mono}>
          {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', gap: 6 },
  title: { color: '#FFB224', fontSize: 11, fontFamily: 'monospace', letterSpacing: 1 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  grow: { flex: 1 },
  input: {
    borderWidth: 1,
    borderColor: '#3A3F48',
    borderRadius: 4,
    padding: 10,
    color: '#E8EAED',
    fontSize: 14,
  },
  button: {
    borderWidth: 1,
    borderColor: '#3A3F48',
    borderRadius: 4,
    padding: 12,
    alignItems: 'center',
  },
  stop: { minWidth: 88, borderColor: '#FF5C5C', backgroundColor: '#FF5C5C' },
  text: { color: '#E8EAED', fontSize: 14 },
  stopText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  link: { color: '#5CB8FF', fontSize: 13 },
  mono: { color: '#9AA0A8', fontSize: 11, fontFamily: 'monospace' },
});
