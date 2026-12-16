import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  type AccessibilityStatus,
  getAccessibilityStatus,
  openAccessibilitySettings,
} from '../../modules/agent-os';
import { CaptureTool } from '../dev/capture-tool';
import { F0NavigationTool } from '../dev/f0-navigation-tool';
import { LlmAgentTool } from '../dev/llm-agent-tool';

// Colors are hard-coded until packages/design-tokens exists.
const COLORS = {
  surface0: '#0A0B0D',
  borderStrong: '#3A3F48',
  textSecondary: '#9AA0A8',
  accent: '#FFB224',
  success: '#3DD68C',
  danger: '#FF5C5C',
};

const STATUS_COPY: Record<AccessibilityStatus, { label: string; color: string }> = {
  disabled: { label: 'Servicio de accesibilidad desactivado', color: COLORS.danger },
  'enabled-not-connected': {
    label: 'Activado, esperando que Android lo conecte',
    color: COLORS.accent,
  },
  connected: { label: 'Servicio de accesibilidad conectado', color: COLORS.success },
};

export default function Home() {
  const [status, setStatus] = useState<AccessibilityStatus>(getAccessibilityStatus);

  const refresh = useCallback(() => setStatus(getAccessibilityStatus()), []);

  // Re-check when the user comes back from system settings.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const copy = STATUS_COPY[status];

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Baqueano</Text>
      <View style={styles.statusRow}>
        <View style={[styles.dot, { backgroundColor: copy.color }]} />
        <Text style={styles.status}>{copy.label}</Text>
      </View>
      {status === 'disabled' && (
        <Pressable
          accessibilityRole="button"
          onPress={openAccessibilitySettings}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        >
          <Text style={styles.buttonText}>Abrir ajustes de accesibilidad</Text>
        </Pressable>
      )}
      {__DEV__ && status === 'connected' && (
        <>
          <LlmAgentTool />
          <F0NavigationTool />
          <CaptureTool />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface0,
    gap: 16,
    padding: 24,
  },
  title: { color: COLORS.accent, fontSize: 28, fontWeight: '600' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  status: { color: COLORS.textSecondary, fontSize: 14 },
  button: {
    borderWidth: 1,
    borderColor: COLORS.accent,
    borderRadius: 4,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  buttonPressed: { backgroundColor: '#FFB2243D' },
  buttonText: { color: COLORS.accent, fontSize: 14, fontWeight: '600' },
});
