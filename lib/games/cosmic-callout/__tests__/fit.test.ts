import { describe, expect, it } from 'vitest';
import { cardFit, featureFit } from '../personal/fit';
import { stableChart } from '../personal/stability';
import type { StableChart } from '../personal/types';
import {
  beginGeneration, castVote, createRoom, finishGeneration, joinRoom, nextCard, setChart, startGame, type Room,
} from '../room/engine';
import { buildView } from '../room/view';
import type { PersonalCard } from '../personal/types';

const chart = (over: Partial<StableChart>): StableChart => ({
  completeness: 'date', placements: [], aspects: [], patterns: [], angles: [], houses: [], excluded: [], ...over,
});
const bea = chart({
  placements: ['Sun in Leo', 'Venus in Leo', 'Mars in Aries', 'Mercury in Virgo (retrograde)', 'Pluto in Scorpio'],
  aspects: ['Moon square Saturn', 'Venus trine Mars'],
  patterns: ['Leo stellium (Sun, Venus, Jupiter)', 'Fire emphasis (5 of 10 planets)'],
});

describe('feature fit', () => {
  it('matches placements exactly, by element, or not at all', () => {
    expect(featureFit('Venus in Leo', bea)).toBe('strong');
    expect(featureFit('Mercury in Virgo', bea)).toBe('strong');
    expect(featureFit('Venus in Sagittarius', bea)).toBe('partial');
    expect(featureFit('Venus in Pisces', bea)).toBe('none');
  });

  it('skips what can’t fairly be compared', () => {
    expect(featureFit('Pluto in Scorpio', bea)).toBeNull();            // generational
    expect(featureFit('Uranus conjunct Neptune', bea)).toBeNull();     // generational aspect
    expect(featureFit('Moon in Cancer', bea)).toBeNull();              // her Moon sign is uncertain
    expect(featureFit('Mars in the 11th house', bea)).toBeNull();      // no birth time, no houses
  });

  it('matches aspects by pair and family, in either order', () => {
    expect(featureFit('Saturn square Moon', bea)).toBe('strong');
    expect(featureFit('Moon opposite Saturn', bea)).toBe('partial');
    expect(featureFit('Mars sextile Venus', bea)).toBe('partial');
    expect(featureFit('Moon trine Saturn', bea)).toBe('none');
  });

  it('matches patterns', () => {
    expect(featureFit('Leo stellium (Mercury, Venus, Mars)', bea)).toBe('strong');
    expect(featureFit('Fire emphasis (4 of 9 planets)', bea)).toBe('strong');
    expect(featureFit('Water emphasis (5 of 10 planets)', bea)).toBe('none');
  });

  it('scores a card from its comparable features', () => {
    expect(cardFit(['Venus in Leo', 'Pluto in Scorpio'], bea)).toBe('strong');
    expect(cardFit(['Venus in Leo', 'Moon trine Saturn', 'Mars in Pisces'], bea)).toBe('partial');
    expect(cardFit(['Venus in Pisces', 'Moon trine Saturn'], bea)).toBe('none');
    expect(cardFit(['Pluto in Scorpio'], bea)).toBeNull();
  });

  it('parses every feature a real chart produces', () => {
    const c = stableChart({ date: '1994-08-21', time: '06:40', place: { lat: 34.05, lng: -118.24 } });
    // A chart compared with itself fits everything it can compare.
    for (const f of [...c.placements, ...c.aspects, ...c.patterns, ...c.angles, ...c.houses]) {
      expect([null, 'strong']).toContain(featureFit(f, c));
    }
  });
});

describe('fit summary at the end of a game', () => {
  let t = 9_000_000;
  const now = () => (t += 1000);
  const rng = (() => { let s = 5; return () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32); })();
  const leo = chart({ placements: ['Sun in Leo'] });
  const pisces = chart({ placements: ['Sun in Pisces'] });
  const card = (i: number, sun: string, sources: string[]): PersonalCard => ({
    id: `ai0${i}`, prompt: `Who is most likely to do thing ${i}?`, trait: `T${i}`, polarity: i % 2 ? 'light' : 'shadow',
    inspiration: [`Sun in ${sun}`], explanation: 'x', sources,
  });

  function play(charts: number): Room {
    let r = createRoom({ code: 'ABCDEF', hostName: 'Amy', hostTokenHash: 'h1', settings: { mode: 'personal' }, now: now() });
    for (const n of ['Bea', 'Cy', 'Dee']) r = joinRoom(r, n, `h-${n}`, now()).room;
    r = setChart(r, 'p1', leo, true, now());     // Amy shares
    r = setChart(r, 'p2', pisces, false, now()); // Bea doesn't
    if (charts >= 3) r = setChart(r, 'p3', leo, true, now());
    r = beginGeneration(r, 'p1', 'd', now());
    r = finishGeneration(r, r.personal!.startedAt!, { cards: [card(1, 'Leo', ['p1']), card(2, 'Pisces', ['p2'])] }, now())!;
    r = startGame(r, 'p1', now(), rng);
    while (r.phase !== 'finished') {
      // Every card goes to whoever's chart inspired it.
      const target = r.personal!.cards.find(c => c.id === r.round!.cardId)!.sources[0];
      for (const v of ['p1', 'p2', 'p3', 'p4']) r = castVote(r, v, target, now());
      r = nextCard(r, 'p1', now());
    }
    return r;
  }

  it('shows each player their own fit, and others’ only if they share their chart', () => {
    const r = play(3);
    const asCy = buildView(r, 1, 'p3', now()).fit!;
    expect(Object.keys(asCy.players).sort()).toEqual(['p1', 'p3']);
    expect(asCy.players.p1).toMatchObject({ scored: 1, strong: 1 });
    const asBea = buildView(r, 1, 'p2', now());
    expect(asBea.fit!.players.p2).toMatchObject({ scored: 1, strong: 1 });
    expect(asBea.personalAwards.find(a => a.playerId === 'p2')!.fit).toBe('strong');
    expect(buildView(r, 1, 'p3', now()).personalAwards.find(a => a.playerId === 'p2')!.fit).toBeUndefined();
  });

  it('gives the group score against chance only with at least 3 charts', () => {
    expect(buildView(play(3), 1, 'p4', now()).fit!.group).toEqual({ matched: 2, total: 2, expected: 0.5 });
    expect(buildView(play(2), 1, 'p4', now()).fit!.group).toBeNull();
  });

  it('is absent before the game ends', () => {
    let r = play(3);
    r = { ...r, phase: 'reveal' };
    expect(buildView(r, 1, 'p1', now()).fit).toBeNull();
  });
});
