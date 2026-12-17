import type { Card, DeckChoice, RoundsChoice } from './types';

// Deck order and round rules shared by both modes.
//
// Definitions used throughout:
// - A round is a card that was awarded to someone. The game target counts
//   rounds only.
// - A skipped card is drawn and set aside without an award. It never returns
//   and does not count as a round, but it does use up a card.
// - The game ends when the round target is reached, the deck runs out, or the
//   host ends it.

export type Rng = () => number; // uniform in [0, 1)

export function cryptoRng(): Rng {
  const buf = new Uint32Array(1);
  return () => {
    globalThis.crypto.getRandomValues(buf);
    return buf[0] / 2 ** 32;
  };
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Shuffles the chosen cards once for a session. For the full deck the light
 * and shadow piles are shuffled separately and interleaved in a random
 * alternation, so any stretch of the game stays close to an even mix (never
 * more than one card apart) while every sign stays equally likely.
 */
export function shuffleDeck(cards: readonly Card[], choice: DeckChoice, rng: Rng): string[] {
  if (choice !== 'full') return shuffle(cards, rng).map(c => c.id);
  const light = shuffle(cards.filter(c => c.polarity === 'light'), rng);
  const shadow = shuffle(cards.filter(c => c.polarity === 'shadow'), rng);
  const out: string[] = [];
  while (light.length || shadow.length) {
    const pair = rng() < 0.5 ? [light.shift(), shadow.shift()] : [shadow.shift(), light.shift()];
    for (const c of pair) if (c) out.push(c.id);
  }
  return out;
}

/** The number of rounds a game will play: the target, capped by the deck. */
export function roundTarget(rounds: RoundsChoice, deckSize: number): number {
  return rounds === 'unlimited' ? deckSize : Math.min(rounds, deckSize);
}

/** True when no further card should be drawn. */
export function isGameOver(awarded: number, cursor: number, deckSize: number, target: number): boolean {
  return awarded >= target || cursor >= deckSize;
}

const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} .'_-]*$/u;

/** Normalises a nickname, or returns an error sentence. */
export function cleanName(raw: unknown, max = 20): { name: string } | { error: string } {
  if (typeof raw !== 'string') return { error: 'Enter a nickname.' };
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!name) return { error: 'Enter a nickname.' };
  if ([...name].length > max) return { error: `Nicknames can be up to ${max} characters.` };
  if (!NAME_RE.test(name)) return { error: 'Use letters, numbers, spaces, and . \' - _ only.' };
  return { name };
}

export function sameName(a: string, b: string): boolean {
  return a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0
    || a.toLocaleLowerCase() === b.toLocaleLowerCase();
}
