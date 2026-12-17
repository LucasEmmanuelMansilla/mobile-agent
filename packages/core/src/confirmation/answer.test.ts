import { describe, expect, it } from 'vitest';

import { interpretAnswer } from './answer';

describe('interpretAnswer', () => {
  it.each([
    'sí',
    'Si',
    'Sí, dale',
    'dale',
    'Dale nomás',
    'confirmo',
    'mandalo',
    'hacelo',
    'ok',
    'okay',
    'de acuerdo',
    'claro',
    'obvio',
    'adelante',
    'correcto',
    'bueno',
  ])('"%s" means yes', (transcript) => {
    expect(interpretAnswer(transcript)).toBe('yes');
  });

  it.each([
    'no',
    'No.',
    'cancelá',
    'cancela',
    'pará',
    'frená',
    'mejor no',
    'todavía no',
    'esperá',
    'basta',
    'negativo',
    'nada',
  ])('"%s" means no', (transcript) => {
    expect(interpretAnswer(transcript)).toBe('no');
  });

  it('lets any negation win, because a wrong "yes" cannot be undone', () => {
    expect(interpretAnswer('sí... no, no, mejor no')).toBe('no');
    expect(interpretAnswer('dale, pero no lo mandes')).toBe('no');
    expect(interpretAnswer('no sé')).toBe('no');
  });

  it.each(['', '   ', 'el perro de mi vecino', 'qué hora es', 'silencio'])(
    '"%s" is unclear',
    (transcript) => {
      expect(interpretAnswer(transcript)).toBe('unclear');
    },
  );

  it('does not mistake words that merely contain yes or no', () => {
    expect(interpretAnswer('nosotros')).toBe('unclear');
    expect(interpretAnswer('siempre')).toBe('unclear');
  });
});
