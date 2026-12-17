export type Answer = 'yes' | 'no' | 'unclear';

/** Lowercase words without accents or punctuation: "Sí, dale!" → ["si", "dale"]. */
function words(transcript: string): string[] {
  return transcript
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
}

const NO = new Set([
  'no',
  'cancela',
  'cancelar',
  'cancelalo',
  'frena',
  'frenar',
  'espera',
  'basta',
  'negativo',
  'nada',
  'nunca',
  'stop',
]);

const YES = new Set([
  'si',
  'dale',
  'confirmo',
  'confirma',
  'mandalo',
  'manda',
  'hacelo',
  'ok',
  'okay',
  'claro',
  'obvio',
  'adelante',
  'correcto',
  'bueno',
  'afirmativo',
  'listo',
]);

/**
 * What a spoken answer to a yes/no question means. Any negation wins over any yes ("sí… no,
 * mejor no" is a no), because a wrong yes can send a message that cannot be taken back.
 */
export function interpretAnswer(transcript: string): Answer {
  const said = words(transcript);
  // "pará" loses its accent in many transcripts; as a preposition ("para mañana") it never
  // opens an answer, so it only counts as "stop" at the start.
  if (said.some((word) => NO.has(word)) || said[0] === 'para') return 'no';
  const joined = said.join(' ');
  if (said.some((word) => YES.has(word)) || joined.includes('de acuerdo')) return 'yes';
  return 'unclear';
}
