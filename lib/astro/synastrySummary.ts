/**
 * synastrySummary.ts
 * Builds per-theme summaries from aspects, overlays, and shared patterns.
 * Each theme is scored against typical pairs (synastryReference.json), so
 * "high" means stronger than most pairs, not just present.
 */

import type {
  SynastryAspect,
  SynastryHouseOverlay,
  SharedPattern,
  SynastryTheme,
  SynastryThemeSummary,
  SalienceLevel,
} from './synastry';
import type { BodyId, NatalChart } from './types';
import SYNASTRY_REFERENCE from './synastryReference.json';

export const ALL_THEMES: SynastryTheme[] = [
  'emotional_bond',
  'attraction_chemistry',
  'communication',
  'commitment_stability',
  'growth_shadow',
  'ease_support',
  'karmic_development',
  'creative_play',
  'conflict_activation',
  'identity_visibility',
  'family_roots',
  'spiritual_unconscious',
];

/** What is known about the two births; fewer contacts can be confirmed without a time or place. */
export type ReferenceKind = 'tt' | 'tu' | 'tp' | 'uu' | 'up' | 'pp';

/** t = time known, u = time unknown, p = time and place unknown; order doesn't matter. */
export function referenceKind(chartA: NatalChart, chartB: NatalChart): ReferenceKind {
  const k = (c: NatalChart) => (c.input.placeUnknown ? 'p' : c.input.timeUnknown ? 'u' : 't');
  const order = 'tup';
  return [k(chartA), k(chartB)].sort((a, b) => order.indexOf(a) - order.indexOf(b)).join('') as ReferenceKind;
}

// Slow bodies: contacts between two of these are shared by everyone of
// similar ages, so they say little about two particular people.
const SLOW: BodyId[] = ['jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'chiron', 'trueNode'];

/**
 * How much evidence a theme has, on an open-ended scale. Squaring means a few
 * strong contacts count for more than many weak ones. House overlays and
 * shared patterns are broader signals than direct aspects, so they count less.
 * The number means nothing alone: any two charts share dozens of contacts, so
 * it is only used to rank a pair against typical pairs (see themeScore).
 */
export function themeStrength(
  theme: SynastryTheme,
  aspects: SynastryAspect[],
  overlays: SynastryHouseOverlay[],
  patterns: SharedPattern[],
): number {
  const sum = (items: { salienceScore: number }[]) => items.reduce((n, x) => n + (x.salienceScore / 100) ** 2, 0);
  const own = aspects.filter(a => a.themes.includes(theme));
  const slow = own.filter(a => SLOW.includes(a.bodyA) && SLOW.includes(a.bodyB));
  return sum(own.filter(a => !slow.includes(a))) + 0.2 * sum(slow)
    + 0.35 * sum(overlays.filter(o => o.themes.includes(theme)))
    + 0.4 * sum(patterns.filter(p => p.themes.includes(theme)));
}

/** Share of typical pairs (1-99) whose evidence for this theme is weaker. 50 is average. */
export function themeScore(theme: SynastryTheme, strength: number, kind: ReferenceKind): number {
  // Reference values at every 5th percentile, from 0 to 100.
  const ref = (SYNASTRY_REFERENCE as Record<ReferenceKind, Record<SynastryTheme, number[]>>)[kind][theme];
  if (strength <= ref[0]) return 1;
  for (let i = 1; i < ref.length; i++) {
    if (strength < ref[i]) {
      const within = (strength - ref[i - 1]) / (ref[i] - ref[i - 1]);
      return Math.min(99, Math.max(1, Math.round((i - 1 + within) * 5)));
    }
  }
  return 99;
}

/**
 * Whether a theme can be judged with what is known about the births. Without
 * birth times and places the Moon drops out of most contacts, for example, so
 * a lack of evidence for Emotional Bond would mean "unknown", not "weak".
 */
export function canJudge(theme: SynastryTheme, kind: ReferenceKind): boolean {
  const ref = (SYNASTRY_REFERENCE as Record<ReferenceKind, Record<SynastryTheme, number[]>>)[kind][theme];
  return ref[2] > 0; // at least 9 in 10 typical pairs show some evidence
}

/** Top 10% of pairs, next 20%, middle 40%, next 20%, bottom 10%. */
export function getThemeLevel(score: number): SalienceLevel {
  if (score >= 90) return 'very_high';
  if (score >= 70) return 'high';
  if (score >= 30) return 'moderate';
  if (score >= 10) return 'low';
  return 'background';
}

export function buildThemeSummaries(
  aspects: SynastryAspect[],
  overlays: SynastryHouseOverlay[],
  patterns: SharedPattern[],
  kind: ReferenceKind = 'tt',
): SynastryThemeSummary[] {
  return ALL_THEMES.filter(theme => canJudge(theme, kind)).map(theme => {
    const score = themeScore(theme, themeStrength(theme, aspects, overlays, patterns), kind);
    return {
      theme,
      score,
      salienceLevel: getThemeLevel(score),
      topAspects:  aspects.filter(a => a.themes.includes(theme)).slice(0, 4),
      topOverlays: overlays.filter(o => o.themes.includes(theme)).slice(0, 3),
      topPatterns: patterns.filter(p => p.themes.includes(theme)).slice(0, 3),
    };
  }).sort((a, b) => b.score - a.score);
}
