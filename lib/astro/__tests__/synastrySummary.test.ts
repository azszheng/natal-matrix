import { describe, it, expect } from 'vitest';
import { computeSynastry } from '../synastryScoring';
import { ALL_THEMES, buildThemeSummaries, canJudge, getThemeLevel, themeScore } from '../synastrySummary';
import type { SynastryAspect, SynastryHouseOverlay } from '../synastry';
import { randomPair, seeded, type Known } from './synastryPairs';

function aspect(salienceScore: number): SynastryAspect {
  return {
    bodyA: 'moon', bodyB: 'venus', kind: 'trine', exactAngle: 120, orb: 1, maxOrb: 6,
    salienceScore, salienceLevel: 'high', themes: ['emotional_bond'], isGenerational: false,
  };
}
function overlay(salienceScore: number): SynastryHouseOverlay {
  return {
    planetOwner: 'A', planet: 'moon', planetSign: 'cancer', planetLon: 100, house: 4,
    salienceScore, salienceLevel: 'moderate', themes: ['emotional_bond'], label: 'test overlay',
  };
}
const bond = (a: SynastryAspect[], o: SynastryHouseOverlay[] = []) =>
  buildThemeSummaries(a, o, []).find(t => t.theme === 'emotional_bond')!.score;

describe('buildThemeSummaries', () => {
  it('never lowers a theme when more evidence is added, and weak evidence barely moves it', () => {
    const strong = [aspect(95), aspect(90), aspect(70)];
    expect(bond([...strong, aspect(60)])).toBeGreaterThanOrEqual(bond(strong));
    const withWeak = bond(strong, [overlay(5)]);
    expect(withWeak).toBeGreaterThanOrEqual(bond(strong));
    expect(withWeak).toBeLessThanOrEqual(bond(strong) + 2);
  });

  it('counts a few strong contacts for more than many weak ones, and overlays for less than aspects', () => {
    expect(bond([aspect(90), aspect(90)])).toBeGreaterThan(bond(Array(9).fill(aspect(20))));
    const many = Array.from({ length: 4 });
    expect(bond([], many.map(() => overlay(80)))).toBeLessThan(bond(many.map(() => aspect(80))));
  });

  it('keeps scores within 1-99', () => {
    expect(themeScore('emotional_bond', 0, 'tt')).toBeGreaterThanOrEqual(1);
    expect(themeScore('emotional_bond', 1e6, 'tt')).toBe(99);
  });
});

describe('canJudge', () => {
  it('judges every theme when both times are known, and leaves out Emotional Bond when the Moon is unknown for both', () => {
    expect(ALL_THEMES.filter(t => !canJudge(t, 'tt'))).toEqual([]);
    expect(canJudge('emotional_bond', 'pp')).toBe(false);
  });
});

describe('theme levels across unrelated pairs', () => {
  // Different pairs from the ones the reference was built from.
  it.each(['tt', 'tu', 'uu', 'tp', 'up', 'pp'] as const)('are spread out rather than high for everyone (%s)', kinds => {
    const r = seeded(4242);
    const strong: Record<string, number> = {};
    const N = 250;
    let perPair = 0;
    for (let i = 0; i < N; i++) {
      for (const t of computeSynastry(...randomPair(r, kinds[0] as Known, kinds[1] as Known)).themes) {
        if (['high', 'very_high'].includes(getThemeLevel(t.score))) { strong[t.theme] = (strong[t.theme] ?? 0) + 1; perPair++; }
      }
    }
    for (const t of ALL_THEMES.filter(x => canJudge(x, kinds))) {
      expect(strong[t] / N, t).toBeGreaterThan(0.17);
      expect(strong[t] / N, t).toBeLessThan(0.43);
    }
    expect(perPair / N).toBeLessThan(4.6); // of 12 themes; it was about 10 before
  }, 60_000);
});
