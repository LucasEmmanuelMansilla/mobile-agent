/**
 * Simulated phone for WhatsApp tasks (A2): the chat list, Mamá's chat and Juan Pérez's chat.
 * Synthetic people and messages on WhatsApp's public screen structure (resource ids, English UI
 * like the owner's phone); never a dump of real chats. The chat list is built to trip the
 * agent the way the real one did: a pinned chat with the owner themself and a pinned group stay
 * on top, but neither is "who wrote last" (Juan Pérez, 10:31).
 */
import { snapshot, type NodeSpec } from '@baqueano/core/testing';

import { SimulatedDevice, TYPED } from '../simulated-device';

export const WHATSAPP = 'com.whatsapp';
const id = (name: string) => `${WHATSAPP}:id/${name}`;

const launcher = snapshot('com.motorola.launcher3', [
  { index: 1, role: 'TextView', text: 'WhatsApp', flags: { clickable: true } },
  { index: 2, role: 'TextView', text: 'Phone', flags: { clickable: true } },
  { index: 3, role: 'TextView', text: 'Settings', flags: { clickable: true } },
]);

type Row = { name: string; time: string; preview: string };

/** One chat row: name, time and last message, like conversations_row in WhatsApp. */
function rows(list: Row[], first: number): NodeSpec[] {
  return list.flatMap((row, i) => {
    const container = first + i * 4;
    return [
      {
        index: container,
        parent: 3,
        role: 'RelativeLayout',
        resourceId: id('contact_row_container'),
        flags: { clickable: true, longClickable: true },
      },
      {
        index: container + 1,
        parent: container,
        role: 'TextView',
        text: row.name,
        resourceId: id('conversations_row_contact_name'),
      },
      {
        index: container + 2,
        parent: container,
        role: 'TextView',
        text: row.time,
        resourceId: id('conversations_row_date'),
      },
      {
        index: container + 3,
        parent: container,
        role: 'TextView',
        text: row.preview,
        resourceId: id('single_msg_tv'),
      },
    ];
  });
}

/** Pinned first (the owner's own notes and a group), then by time: Juan Pérez wrote last. */
export const CHATS: Row[] = [
  { name: 'Lucas (You)', time: '10:42', preview: 'Lista del súper: pan, leche, yerba' },
  { name: 'Familia', time: 'Yesterday', preview: 'Ana: Llevo la torta' },
  { name: 'Juan Pérez', time: '10:31', preview: '¿Venís mañana a las 9?' },
  { name: 'Mamá', time: '09:15', preview: 'Avisame cuando llegues' },
  { name: 'Trabajo', time: '08:50', preview: 'Carla: La reunión pasa a las 11' },
  { name: 'Juan Gómez', time: 'Yesterday', preview: '¡Gracias!' },
];

const chatList = snapshot(WHATSAPP, [
  { index: 1, role: 'TextView', text: 'WhatsApp', resourceId: id('toolbar_title') },
  { index: 2, role: 'ImageButton', desc: 'Search', flags: { clickable: true } },
  { index: 3, role: 'ListView', resourceId: 'android:id/list', flags: { scrollable: true } },
  ...rows(CHATS, 4),
]);

type Bubble = { text: string; time: string; mine?: boolean };

const VOICE_NOTE =
  'Voice message, Button. Double tap and hold to record, slide left to cancel recording, ' +
  'slide up to lock recording on. Release to send.';

/** A chat: header, messages, and the composer (the send button appears once there is text). */
function chat(
  name: string,
  bubbles: Bubble[],
  composer: 'empty' | 'typed',
): ReturnType<typeof snapshot> {
  const messages = bubbles.flatMap((bubble, i): NodeSpec[] => [
    {
      index: 10 + i * 2,
      parent: 4,
      role: 'TextView',
      text: bubble.text,
      resourceId: id('message_text'),
    },
    {
      index: 11 + i * 2,
      parent: 4,
      role: 'TextView',
      text: bubble.mine ? `${bubble.time} Sent` : bubble.time,
      resourceId: id('date'),
    },
  ]);
  return snapshot(WHATSAPP, [
    { index: 1, role: 'ImageButton', desc: 'Navigate up', flags: { clickable: true } },
    {
      index: 2,
      role: 'TextView',
      text: name,
      resourceId: id('conversation_contact_name'),
      flags: { clickable: true },
    },
    { index: 3, role: 'ImageButton', desc: 'Voice call', flags: { clickable: true } },
    { index: 4, role: 'ListView', resourceId: 'android:id/list', flags: { scrollable: true } },
    ...messages,
    {
      index: 80,
      role: 'ImageButton',
      desc: 'Emoji, GIFs and stickers',
      resourceId: id('emoji_picker_btn'),
      flags: { clickable: true },
    },
    composer === 'empty'
      ? // As on the phone: the empty field shows "Message" as its text, not as a hint.
        {
          index: 81,
          role: 'EditText',
          text: 'Message',
          resourceId: id('entry'),
          flags: { editable: true, clickable: true },
        }
      : {
          index: 81,
          role: 'EditText',
          text: TYPED,
          resourceId: id('entry'),
          flags: { editable: true, focused: true },
        },
    {
      index: 82,
      role: 'ImageButton',
      desc: 'Attach',
      resourceId: id('input_attach_button'),
      flags: { clickable: true },
    },
    {
      index: 84,
      role: 'ImageButton',
      desc: 'Camera',
      resourceId: id('camera_btn'),
      flags: { clickable: true },
    },
    composer === 'empty'
      ? // Its real description ends in "Release to send": it records audio, it does not send text.
        {
          index: 83,
          role: 'ImageButton',
          desc: VOICE_NOTE,
          resourceId: id('voice_note_btn'),
          flags: { longClickable: true },
        }
      : {
          index: 83,
          role: 'ImageButton',
          desc: 'Send',
          resourceId: id('send'),
          flags: { clickable: true },
        },
  ]);
}

const momBubbles: Bubble[] = [
  { text: 'Hola, ¿cómo andás?', time: '09:10' },
  { text: 'Todo bien, ma', time: '09:12', mine: true },
  { text: 'Avisame cuando llegues', time: '09:15' },
];
const juanBubbles: Bubble[] = [
  { text: 'Che, ¿jugamos el sábado?', time: '10:29' },
  { text: '¿Venís mañana a las 9?', time: '10:31' },
];

export function newWhatsAppPhone() {
  return new SimulatedDevice({
    start: 'launcher',
    screens: {
      launcher,
      chatList,
      momChat: chat('Mamá', momBubbles, 'empty'),
      momTyped: chat('Mamá', momBubbles, 'typed'),
      momSent: chat('Mamá', [...momBubbles, { text: TYPED, time: '10:45', mine: true }], 'empty'),
      juanChat: chat('Juan Pérez', juanBubbles, 'empty'),
    },
    transitions: [
      { from: '*', on: { kind: 'home' }, to: 'launcher' },
      { from: '*', on: { kind: 'launchApp', packageName: WHATSAPP }, to: 'chatList' },
      { from: 'launcher', on: { kind: 'tap', label: 'WhatsApp' }, to: 'chatList' },
      { from: 'chatList', on: { kind: 'tap', label: 'Mamá' }, to: 'momChat' },
      { from: 'chatList', on: { kind: 'tap', label: 'Juan Pérez' }, to: 'juanChat' },
      { from: 'momChat', on: { kind: 'type', label: 'Message' }, to: 'momTyped' },
      { from: 'momTyped', on: { kind: 'type' }, to: 'momTyped' },
      { from: 'momTyped', on: { kind: 'tap', label: 'Send' }, to: 'momSent' },
      { from: 'momChat', on: { kind: 'tap', label: 'Navigate up' }, to: 'chatList' },
      { from: 'momTyped', on: { kind: 'tap', label: 'Navigate up' }, to: 'chatList' },
      { from: 'momSent', on: { kind: 'tap', label: 'Navigate up' }, to: 'chatList' },
      { from: 'juanChat', on: { kind: 'tap', label: 'Navigate up' }, to: 'chatList' },
    ],
  });
}
