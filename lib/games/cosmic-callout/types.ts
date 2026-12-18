// Shared types for Cosmic Callout. Safe to import on client and server: no
// card content lives here.

export const SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
] as const;
export type Sign = typeof SIGNS[number];

export const ELEMENTS = ['Fire', 'Earth', 'Air', 'Water'] as const;
export type Element = typeof ELEMENTS[number];

export const SIGN_ELEMENT: Record<Sign, Element> = {
  Aries: 'Fire', Leo: 'Fire', Sagittarius: 'Fire',
  Taurus: 'Earth', Virgo: 'Earth', Capricorn: 'Earth',
  Gemini: 'Air', Libra: 'Air', Aquarius: 'Air',
  Cancer: 'Water', Scorpio: 'Water', Pisces: 'Water',
};

// Each glyph carries U+FE0E (text presentation) so phones draw the ink
// symbol rather than a coloured emoji tile.
const TEXT = '\uFE0E';
export const SIGN_GLYPH: Record<Sign, string> = {
  Aries: `♈${TEXT}`, Taurus: `♉${TEXT}`, Gemini: `♊${TEXT}`, Cancer: `♋${TEXT}`, Leo: `♌${TEXT}`, Virgo: `♍${TEXT}`,
  Libra: `♎${TEXT}`, Scorpio: `♏${TEXT}`, Sagittarius: `♐${TEXT}`, Capricorn: `♑${TEXT}`, Aquarius: `♒${TEXT}`, Pisces: `♓${TEXT}`,
};

export type Polarity = 'light' | 'shadow';

export type Card = {
  id: string;
  prompt: string;
  sign: Sign;
  element: Element;
  polarity: Polarity;
  trait: string;
};

export type DeckChoice = 'full' | 'light' | 'shadow';
export type RoundsChoice = 12 | 24 | 36 | 'unlimited';

export const DECK_CHOICES: { id: DeckChoice; label: string; size: number }[] = [
  { id: 'full',   label: 'Full deck',   size: 144 },
  { id: 'light',  label: 'Light only',  size: 72 },
  { id: 'shadow', label: 'Shadow only', size: 72 },
];
export const ROUND_CHOICES: RoundsChoice[] = [12, 24, 36, 'unlimited'];

// Temporarily 2 so the game can be tried alone on two devices; the spec
// minimum is 3. Set back to 3 before inviting groups.
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
export const NAME_MAX = 20;

/** One card actually awarded to one player in one round. */
export type Award = {
  roundId: string;
  playerId: string;
  card: Card;
  /** Present only in multiplayer rooms that showed vote totals. */
  agreement?: { recipientVotes: number; validVotes: number };
};
