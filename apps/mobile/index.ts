/**
 * App entry. Before Expo Router loads, it registers the task the native side runs when the
 * accessibility button is pressed and no JS is up (Android killed the process, or the phone
 * rebooted): it starts the assistant with no screen and opens the conversation.
 */
import { AppRegistry } from 'react-native';

AppRegistry.registerHeadlessTask('BaqueanoInvoke', () => async () => {
  const { assistant, startAssistantHost } = await import('./src/agent/assistant-host');
  startAssistantHost();
  await assistant.invoke();
});

// Expo Router must come last (docs: custom entry point).
import 'expo-router/entry';
