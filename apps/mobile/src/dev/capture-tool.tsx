import { buildContext } from '@baqueano/core';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { nativeClock, nativePerception } from '../agent/native-ports';

const DELAY_MS = 5000;

type CaptureState =
  | { status: 'idle' }
  | { status: 'waiting' }
  | { status: 'done'; packageName: string; nodes: number; ms: number; context: string }
  | { status: 'error'; message: string };

/**
 * Dev-only: captures whatever app is in front 5 s after tapping, and shows the context the LLM
 * would receive. The wait uses the native clock, so it also works while Baqueano is in background.
 */
export function CaptureTool() {
  const [state, setState] = useState<CaptureState>({ status: 'idle' });

  const capture = async () => {
    setState({ status: 'waiting' });
    try {
      await nativeClock.sleep(DELAY_MS);
      const start = Date.now();
      const snapshot = await nativePerception.snapshot();
      const ms = Date.now() - start;
      const context = buildContext(snapshot);
      console.log(
        `[capture] ${snapshot.packageName} nodes=${snapshot.nodes.length} ms=${ms}\n${context}`,
      );
      setState({
        status: 'done',
        packageName: snapshot.packageName,
        nodes: snapshot.nodes.length,
        ms,
        context,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.log(`[capture] error: ${message}`);
      setState({ status: 'error', message });
    }
  };

  return (
    <View style={styles.box}>
      <Text style={styles.heading}>Herramientas de desarrollo</Text>
      <Pressable
        accessibilityRole="button"
        disabled={state.status === 'waiting'}
        onPress={capture}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Text style={styles.buttonText}>
          {state.status === 'waiting' ? 'Cambiá de app… capturo en 5 s' : 'Capturar en 5 s'}
        </Text>
      </Pressable>
      {state.status === 'done' && (
        <>
          <Text style={styles.meta}>
            {state.packageName} · {state.nodes} nodos · {state.ms} ms
          </Text>
          <ScrollView style={styles.output}>
            <Text style={styles.mono}>{state.context}</Text>
          </ScrollView>
        </>
      )}
      {state.status === 'error' && <Text style={styles.error}>{state.message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', gap: 8, borderTopWidth: 1, borderColor: '#262A31', paddingTop: 16 },
  heading: { color: '#5F6670', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 },
  button: {
    borderWidth: 1,
    borderColor: '#3A3F48',
    borderRadius: 4,
    padding: 12,
    alignItems: 'center',
  },
  pressed: { backgroundColor: '#181B21' },
  buttonText: { color: '#E8EAED', fontSize: 14 },
  meta: { color: '#5CB8FF', fontSize: 12, fontFamily: 'monospace' },
  output: { maxHeight: 320, backgroundColor: '#111317', borderRadius: 4, padding: 8 },
  mono: { color: '#9AA0A8', fontSize: 11, fontFamily: 'monospace' },
  error: { color: '#FF5C5C', fontSize: 12 },
});
