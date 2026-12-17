import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { startAssistantHost } from '../agent/assistant-host';
import { requestMicrophone } from '../agent/native-confirmation';

export default function RootLayout() {
  useEffect(() => {
    // The accessibility button works from anywhere once the app has started once.
    startAssistantHost();
    // Asked now, with the app in front: during a run it would hide under the agent's overlay.
    void requestMicrophone();
  }, []);

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#0A0B0D' },
        }}
      />
    </>
  );
}
