import type { ExpoConfig } from 'expo/config';

import { withWindowsCmake } from './plugins/with-windows-cmake.ts';

const config: ExpoConfig = {
  name: 'Baqueano',
  slug: 'baqueano',
  scheme: 'baqueano',
  version: '0.1.0',
  platforms: ['android'],
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: '#0A0B0D',
  android: {
    package: 'dev.baqueano.mobile',
    adaptiveIcon: {
      backgroundColor: '#0A0B0D',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 30,
        },
      },
    ],
  ],
};

export default withWindowsCmake(config);
