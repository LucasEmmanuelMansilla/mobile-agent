/**
 * Simulated phone for system tasks (apps, volume, flashlight, Wi-Fi, Bluetooth, airplane mode),
 * in two brand styles: a Pixel in English and a Samsung in Spanish. Settings pages are the ones
 * Android's own intents open on each brand: same switch, different labels and layout. Built from
 * how those pages are structured, not copied from any particular phone; app names are generic.
 */
import { SETTINGS_PAGES } from '@baqueano/core';
import { snapshot } from '@baqueano/core/testing';

import { SimulatedDevice, type SystemState } from '../simulated-device';

export type Brand = 'pixel' | 'samsung';

const SETTINGS = 'com.android.settings';

type Nodes = Parameters<typeof snapshot>[1];
type Toggle = 'wifi' | 'bluetooth' | 'airplane';

type BrandStyle = {
  launcher: string;
  calculator: { label: string; packageName: string; keys: string[] };
  apps: { label: string; packageName: string }[];
  pages: Record<Toggle, (on: boolean) => Nodes>;
  /** Settings' main menu. */
  menu: string[];
  /** The label a tap answers to on each page, with the switch on and off. */
  switches: Record<Toggle, { on: string; off: string }>;
};

const switchNode = (index: number, parent: number, on: boolean) => ({
  index,
  parent,
  role: 'Switch',
  resourceId: 'android:id/switch_widget',
  flags: { clickable: true, checkable: true, checked: on },
});

const PIXEL: BrandStyle = {
  launcher: 'com.google.android.apps.nexuslauncher',
  calculator: {
    label: 'Calculator',
    packageName: 'com.google.android.calculator',
    keys: ['7', '8', '9', '÷', 'AC'],
  },
  apps: [
    { label: 'Calendar', packageName: 'com.google.android.calendar' },
    { label: 'Camera', packageName: 'com.google.android.GoogleCamera' },
    { label: 'Chrome', packageName: 'com.android.chrome' },
    { label: 'Clock', packageName: 'com.google.android.deskclock' },
    { label: 'Gmail', packageName: 'com.google.android.gm' },
    { label: 'Maps', packageName: 'com.google.android.apps.maps' },
    { label: 'Photos', packageName: 'com.google.android.apps.photos' },
    { label: 'YouTube', packageName: 'com.google.android.youtube' },
    { label: 'YouTube Music', packageName: 'com.google.android.apps.youtube.music' },
    { label: 'WhatsApp', packageName: 'com.whatsapp' },
    { label: 'Mercado Libre', packageName: 'com.mercadolibre' },
    { label: 'Settings', packageName: SETTINGS },
  ],
  pages: {
    // Pixel's Wi-Fi intent opens "Internet": a Wi-Fi row with its switch, then the networks.
    wifi: (on) => [
      { index: 1, role: 'RecyclerView', flags: { scrollable: true } },
      { index: 2, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
      { index: 3, parent: 2, role: 'TextView', text: 'Wi‑Fi' },
      switchNode(4, 2, on),
      ...(on
        ? [
            { index: 5, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
            { index: 6, parent: 5, role: 'TextView', text: 'Casa' },
            { index: 7, parent: 5, role: 'TextView', text: 'Connected' },
          ]
        : []),
      { index: 8, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
      { index: 9, parent: 8, role: 'TextView', text: 'Network preferences' },
    ],
    bluetooth: (on) => [
      { index: 1, role: 'RecyclerView', flags: { scrollable: true } },
      { index: 2, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
      { index: 3, parent: 2, role: 'TextView', text: 'Use Bluetooth' },
      switchNode(4, 2, on),
      ...(on
        ? [
            { index: 5, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
            { index: 6, parent: 5, role: 'TextView', text: 'Pair new device' },
          ]
        : []),
    ],
    airplane: (on) => [
      { index: 1, role: 'RecyclerView', flags: { scrollable: true } },
      { index: 2, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
      { index: 3, parent: 2, role: 'TextView', text: 'Internet' },
      { index: 4, parent: 2, role: 'TextView', text: on ? 'Airplane mode is on' : 'Casa' },
      { index: 5, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
      { index: 6, parent: 5, role: 'TextView', text: 'Airplane mode' },
      switchNode(7, 5, on),
      { index: 8, parent: 1, role: 'LinearLayout', flags: { clickable: true } },
      { index: 9, parent: 8, role: 'TextView', text: 'Hotspot & tethering' },
    ],
  },
  menu: [
    'Network & internet',
    'Connected devices',
    'Apps',
    'Sound & vibration',
    'Display',
    'Battery',
  ],
  switches: {
    wifi: { on: 'Wi‑Fi', off: 'Wi‑Fi' },
    bluetooth: { on: 'Use Bluetooth', off: 'Use Bluetooth' },
    airplane: { on: 'Airplane mode', off: 'Airplane mode' },
  },
};

/** One UI: a switch bar on top whose label is the state ("Activado"/"Desactivado"). */
const samsungBar = (on: boolean): Nodes => [
  {
    index: 2,
    role: 'LinearLayout',
    resourceId: 'com.android.settings:id/switch_bar',
    flags: { clickable: true },
  },
  { index: 3, parent: 2, role: 'TextView', text: on ? 'Activado' : 'Desactivado' },
  switchNode(4, 2, on),
];

const SAMSUNG: BrandStyle = {
  launcher: 'com.sec.android.app.launcher',
  calculator: {
    label: 'Calculadora',
    packageName: 'com.sec.android.app.popupcalculator',
    keys: ['7', '8', '9', '÷', 'C'],
  },
  apps: [
    { label: 'Calendario', packageName: 'com.samsung.android.calendar' },
    { label: 'Cámara', packageName: 'com.sec.android.app.camera' },
    { label: 'Chrome', packageName: 'com.android.chrome' },
    { label: 'Reloj', packageName: 'com.sec.android.app.clockpackage' },
    { label: 'Galería', packageName: 'com.sec.android.gallery3d' },
    { label: 'Mis archivos', packageName: 'com.sec.android.app.myfiles' },
    { label: 'Samsung Notes', packageName: 'com.samsung.android.app.notes' },
    { label: 'YouTube', packageName: 'com.google.android.youtube' },
    { label: 'WhatsApp', packageName: 'com.whatsapp' },
    { label: 'Mercado Libre', packageName: 'com.mercadolibre' },
    { label: 'Ajustes', packageName: SETTINGS },
  ],
  pages: {
    wifi: (on) => [
      { index: 1, role: 'TextView', text: 'Wi-Fi' },
      ...samsungBar(on),
      { index: 5, role: 'RecyclerView', flags: { scrollable: true } },
      ...(on
        ? [
            { index: 6, parent: 5, role: 'TextView', text: 'Red actual' },
            { index: 7, parent: 5, role: 'LinearLayout', flags: { clickable: true } },
            { index: 8, parent: 7, role: 'TextView', text: 'Casa' },
            { index: 9, parent: 7, role: 'TextView', text: 'Conectado' },
          ]
        : [
            {
              index: 6,
              parent: 5,
              role: 'TextView',
              text: 'Para ver las redes disponibles, active Wi-Fi.',
            },
          ]),
    ],
    bluetooth: (on) => [
      { index: 1, role: 'TextView', text: 'Bluetooth' },
      ...samsungBar(on),
      { index: 5, role: 'RecyclerView', flags: { scrollable: true } },
      {
        index: 6,
        parent: 5,
        role: 'TextView',
        text: on
          ? 'Dispositivos disponibles'
          : 'Active Bluetooth para conectarse con dispositivos cercanos.',
      },
    ],
    // Samsung's airplane intent opens "Conexiones": rows with a switch each.
    airplane: (on) => [
      { index: 1, role: 'TextView', text: 'Conexiones' },
      { index: 2, role: 'RecyclerView', flags: { scrollable: true } },
      { index: 3, parent: 2, role: 'LinearLayout', flags: { clickable: true } },
      { index: 4, parent: 3, role: 'TextView', text: 'Wi-Fi' },
      { index: 5, parent: 2, role: 'LinearLayout', flags: { clickable: true } },
      { index: 6, parent: 5, role: 'TextView', text: 'Modo Avión' },
      switchNode(7, 5, on),
      { index: 8, parent: 2, role: 'LinearLayout', flags: { clickable: true } },
      { index: 9, parent: 8, role: 'TextView', text: 'Uso de datos' },
    ],
  },
  menu: [
    'Conexiones',
    'Dispositivos conectados',
    'Sonidos y vibración',
    'Pantalla',
    'Batería',
    'Aplicaciones',
  ],
  switches: {
    wifi: { on: 'Activado', off: 'Desactivado' },
    bluetooth: { on: 'Activado', off: 'Desactivado' },
    airplane: { on: 'Modo Avión', off: 'Modo Avión' },
  },
};

const STYLES: Record<Brand, BrandStyle> = { pixel: PIXEL, samsung: SAMSUNG };

export type SystemPhoneOptions = { brand: Brand; system?: Partial<SystemState> };

/** The defaults: Wi-Fi on (and in use), Bluetooth and airplane mode off. */
export function newSystemPhone({ brand, system = {} }: SystemPhoneOptions) {
  const style = STYLES[brand];
  const { calculator: calc } = style;
  const launcher = snapshot(style.launcher, [
    { index: 1, role: 'TextView', text: 'WhatsApp', flags: { clickable: true } },
    { index: 2, role: 'TextView', text: 'Chrome', flags: { clickable: true } },
    { index: 3, role: 'TextView', text: 'Mercado Libre', flags: { clickable: true } },
  ]);
  const calculator = snapshot(
    calc.packageName,
    calc.keys.map((key, i) => ({
      index: i + 1,
      role: 'Button',
      text: key,
      flags: { clickable: true },
    })),
  );
  const startsOn: Record<Toggle, boolean> = {
    wifi: system.wifi ?? true,
    bluetooth: system.bluetooth ?? false,
    airplane: system.airplane ?? false,
  };
  // Any other page (sound, display...) or Settings itself: a generic Settings screen.
  const settingsMain = snapshot(SETTINGS, [
    { index: 1, role: 'RecyclerView', flags: { scrollable: true } },
    ...style.menu.map((label, i) => ({
      index: i + 2,
      parent: 1,
      role: 'TextView',
      text: label,
      flags: { clickable: true },
    })),
  ]);
  const screens: Record<string, ReturnType<typeof snapshot>> = {
    launcher,
    calculator,
    settingsMain,
  };
  const transitions: ConstructorParameters<typeof SimulatedDevice>[0]['transitions'] = [
    { from: '*', on: { kind: 'home' }, to: 'launcher' },
    { from: '*', on: { kind: 'launchApp', packageName: calc.packageName }, to: 'calculator' },
  ];
  for (const toggle of ['wifi', 'bluetooth', 'airplane'] as const) {
    const on = `${toggle}On`;
    const off = `${toggle}Off`;
    screens[on] = snapshot(SETTINGS, style.pages[toggle](true));
    screens[off] = snapshot(SETTINGS, style.pages[toggle](false));
    const start = startsOn[toggle] ? on : off;
    transitions.push(
      { from: '*', on: { kind: 'openSettings', page: toggle }, to: start },
      {
        from: on,
        on: { kind: 'tap', label: style.switches[toggle].on },
        to: off,
        set: { [toggle]: false },
      },
      {
        from: off,
        on: { kind: 'tap', label: style.switches[toggle].off },
        to: on,
        set: { [toggle]: true },
      },
    );
  }
  // Pixel's Wi-Fi page is its Internet page: either intent lands there.
  transitions.push({
    from: '*',
    on: { kind: 'openSettings', page: 'internet' },
    to: startsOn.wifi ? 'wifiOn' : 'wifiOff',
  });
  // Pages without a screen of their own land on Settings, as the fallback intent would.
  transitions.push({
    from: '*',
    on: { kind: 'launchApp', packageName: SETTINGS },
    to: 'settingsMain',
  });
  for (const page of SETTINGS_PAGES) {
    transitions.push({ from: '*', on: { kind: 'openSettings', page }, to: 'settingsMain' });
  }
  return new SimulatedDevice({
    start: 'launcher',
    screens,
    transitions,
    system: {
      apps: [{ label: calc.label, packageName: calc.packageName }, ...style.apps],
      ...system,
    },
  });
}
