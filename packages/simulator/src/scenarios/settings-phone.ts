/**
 * Simulated phone for Settings flows: launcher → Settings → Display (Dark theme off/on), plus a
 * Battery Saver popup for fault injection. Screens mirror the real ones dumped in spike 01
 * (system UI in English). Shared by the F0 scenarios and the evals.
 */
import { snapshot } from '@baqueano/core/testing';

import { SimulatedDevice } from '../simulated-device';

export const SETTINGS = 'com.android.settings';

const launcher = snapshot('com.motorola.launcher3', [
  { index: 1, role: 'TextView', text: 'WhatsApp', flags: { clickable: true } },
]);
const settingsMain = snapshot(SETTINGS, [
  { index: 1, role: 'RecyclerView', flags: { scrollable: true } },
  { index: 2, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
  { index: 3, parent: 2, role: 'TextView', text: 'Network & internet' },
  { index: 4, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
  { index: 5, parent: 4, role: 'TextView', text: 'Display' },
  { index: 6, parent: 4, role: 'TextView', text: 'Dark theme, font size, brightness' },
  { index: 7, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
  { index: 8, parent: 7, role: 'TextView', text: 'Battery' },
]);
const display = (dark: boolean) =>
  snapshot(SETTINGS, [
    { index: 1, role: 'RecyclerView', flags: { scrollable: true } },
    { index: 2, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
    { index: 3, parent: 2, role: 'TextView', text: 'Brightness level' },
    { index: 4, parent: 1, role: 'TextView', text: 'Appearance' },
    { index: 5, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
    { index: 6, parent: 5, role: 'TextView', text: 'Dark theme' },
    {
      index: 7,
      parent: 5,
      role: 'Switch',
      resourceId: 'android:id/switch_widget',
      flags: { clickable: true, checkable: true, checked: dark },
    },
  ]);
const batterySaverPopup = snapshot(SETTINGS, [
  { index: 1, role: 'TextView', text: 'Battery Saver is on', resourceId: 'android:id/alertTitle' },
  {
    index: 2,
    role: 'Button',
    text: 'OK',
    resourceId: 'android:id/button1',
    flags: { clickable: true },
  },
]);

export function newSettingsPhone() {
  return new SimulatedDevice({
    start: 'launcher',
    screens: {
      launcher,
      settingsMain,
      display: display(false),
      displayDark: display(true),
      batterySaverPopup,
    },
    transitions: [
      { from: 'launcher', on: { kind: 'launchApp', packageName: SETTINGS }, to: 'settingsMain' },
      { from: 'settingsMain', on: { kind: 'tap', label: 'Display' }, to: 'display' },
      { from: 'display', on: { kind: 'tap', label: 'Dark theme' }, to: 'displayDark' },
      { from: 'batterySaverPopup', on: { kind: 'tap', label: 'OK' }, to: 'displayDark' },
    ],
  });
}
