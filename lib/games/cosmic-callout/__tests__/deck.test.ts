import { describe, it, expect } from 'vitest';
import deckFile from '@/data/games/cosmic-callout-deck.json';
import { CARDS, cardsFor, validateDeck } from '../deck';
import { shuffleDeck, roundTarget } from '../rules';
import { SIGNS, SIGN_ELEMENT, type Card } from '../types';

describe('canonical deck', () => {
  it('meets every content rule', () => {
    expect(validateDeck(CARDS)).toEqual([]);
  });

  it('has 144 unique IDs and prompts, 12 per sign, 6 light and 6 shadow each', () => {
    expect(new Set(CARDS.map(c => c.id)).size).toBe(144);
    expect(new Set(CARDS.map(c => c.prompt)).size).toBe(144);
    for (const s of SIGNS) {
      const own = CARDS.filter(c => c.sign === s);
      expect(own).toHaveLength(12);
      expect(own.filter(c => c.polarity === 'light')).toHaveLength(6);
      expect(own.every(c => c.element === SIGN_ELEMENT[s])).toBe(true);
    }
    expect(cardsFor('light')).toHaveLength(72);
    expect(cardsFor('shadow')).toHaveLength(72);
  });

  it('uses the supplied text unchanged', () => {
    expect(CARDS).toEqual(deckFile.cards);
    expect(CARDS.every(c => c.prompt.startsWith('Who is most likely to ') && c.trait.trim())).toBe(true);
  });

  it('flags a broken deck', () => {
    const broken: Card[] = CARDS.map((c, i) => (i === 0 ? { ...c, element: 'Water' as const } : c)).slice(0, 143);
    const problems = validateDeck(broken);
    expect(problems.some(p => p.includes('expected 144'))).toBe(true);
    expect(problems.some(p => p.includes('should be Fire'))).toBe(true);
  });
});

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;
    return seed / 2 ** 32;
  };
}

describe('session shuffle', () => {
  it('never repeats a card within a session', () => {
    for (const choice of ['full', 'light', 'shadow'] as const) {
      const order = shuffleDeck(cardsFor(choice), choice, seeded(7));
      expect(new Set(order).size).toBe(order.length);
      expect(order).toHaveLength(choice === 'full' ? 144 : 72);
    }
  });

  it('keeps the full deck evenly mixed between light and shadow at every point', () => {
    const order = shuffleDeck(CARDS, 'full', seeded(42));
    const byId = new Map(CARDS.map(c => [c.id, c]));
    let diff = 0;
    for (const id of order) {
      diff += byId.get(id)!.polarity === 'light' ? 1 : -1;
      expect(Math.abs(diff)).toBeLessThanOrEqual(2);
    }
    expect(diff).toBe(0);
  });

  it('does not favour any sign early in the deck', () => {
    const counts = new Map<string, number>();
    const byId = new Map(CARDS.map(c => [c.id, c]));
    for (let s = 1; s <= 600; s++) {
      for (const id of shuffleDeck(CARDS, 'full', seeded(s * 97)).slice(0, 12)) {
        const sign = byId.get(id)!.sign;
        counts.set(sign, (counts.get(sign) ?? 0) + 1);
      }
    }
    // 600 games × 12 cards / 12 signs = 600 expected per sign
    for (const sign of SIGNS) expect(Math.abs((counts.get(sign) ?? 0) - 600)).toBeLessThan(120);
  });

  it('caps rounds to the cards available', () => {
    expect(roundTarget(24, 144)).toBe(24);
    expect(roundTarget('unlimited', 72)).toBe(72);
    expect(roundTarget(36, 10)).toBe(10);
  });
});
