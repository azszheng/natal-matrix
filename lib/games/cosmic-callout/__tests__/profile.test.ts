import { describe, it, expect } from 'vitest';
import { CARDS } from '../deck';
import { buildProfile, isHighAgreement, profileSummaryText } from '../profile';
import type { Award, Sign } from '../types';

const card = (sign: Sign, polarity: 'light' | 'shadow', skip = 0) =>
  CARDS.filter(c => c.sign === sign && c.polarity === polarity)[skip];

describe('social zodiac profile', () => {
  it('reports no cards without NaN or an invented sign', () => {
    const p = buildProfile({ id: 'a', name: 'Ana' }, []);
    expect(p.total).toBe(0);
    expect(p.dominant).toEqual([]);
    expect(p.signs.every(s => s.percent === 0 && !Number.isNaN(s.percent))).toBe(true);
    expect(p.light.percent).toBe(0);
    expect(profileSummaryText(p)).toContain('No cards received yet.');
  });

  it('counts signs, polarity and elements, and keeps tied archetypes', () => {
    const awards: Award[] = [
      { roundId: 'r1', playerId: 'a', card: card('Aries', 'light') },
      { roundId: 'r2', playerId: 'a', card: card('Aries', 'shadow') },
      { roundId: 'r3', playerId: 'a', card: card('Pisces', 'light') },
      { roundId: 'r4', playerId: 'a', card: card('Pisces', 'shadow') },
      { roundId: 'r5', playerId: 'b', card: card('Leo', 'light') },
    ];
    const p = buildProfile({ id: 'a', name: 'Ana' }, awards);
    expect(p.total).toBe(4);
    expect(p.dominant).toEqual(['Aries', 'Pisces']);
    expect(p.signs.find(s => s.sign === 'Aries')!.percent).toBe(50);
    expect(p.light).toEqual({ count: 2, percent: 50 });
    expect(p.elements.find(e => e.element === 'Fire')!.count).toBe(2);
    expect(p.elements.find(e => e.element === 'Water')!.count).toBe(2);
    expect(p.received.map(r => r.roundId)).toEqual(['r1', 'r2', 'r3', 'r4']);
  });

  it('flags high agreement only from stored aggregates with enough votes', () => {
    expect(isHighAgreement({ recipientVotes: 3, validVotes: 4 })).toBe(true);
    expect(isHighAgreement({ recipientVotes: 2, validVotes: 2 })).toBe(false); // too few votes
    expect(isHighAgreement({ recipientVotes: 2, validVotes: 4 })).toBe(false);
    expect(isHighAgreement(undefined)).toBe(false);
  });
});
